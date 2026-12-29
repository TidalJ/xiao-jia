import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { Actors, CatActor, PersonActor, World, type AreaId } from "./actors";
import { Clearing, cuts, melts, roomRects, stays, type Block, type ClearView, type Seen } from "./clearing";
import {
  fitBox, FOLLOW_DIST, FOLLOW_FOV, FOLLOW_PITCH_DEG, HouseCameraController, type CameraFocus, type CameraFraming, type CameraReadout, type FollowAnchor,
} from "./camera";
import { furnishSteps, type HomeBuild, type HomeItem } from "./furnish";
import { attachGestures } from "./gestures";
import { createHomeState, type HomeState, type HomeStateInput } from "./homeState";
import { Labels } from "./labels";
import { HomeLamps } from "./lamps";
import type { Body } from "./mover";
import type { Look, OutfitId } from "./parts/characters/types";
import { logPerfSummary, markSettled, markStage } from "./perf";
import { getPlace, prepareAhead, visitors, type PlaceBuild, type PlaceTap, type PlaceView } from "./places";
import { HOME, HOME_ROOMS, WALLS, roomAt, type Point, type Rect, type RoomId } from "./plan";
import { Robot } from "./robot";
import type { PlaceId, Scene3D, SpotId, TapTarget, Using, Who } from "./sceneTypes";
import { buildShell } from "./shell";
import { TV_CHANNELS, type PcMode } from "./screens";
import { createStage, SKY, type Stage } from "./stage";
import { createTaps } from "./taps";
import { bestYaw, type Subject } from "./viewpoint";

export type { Scene3D } from "./sceneTypes";
export { drawPcScreen, drawTvScreen, TV_CHANNELS, type PcMode } from "./screens";
export type { OutfitId } from "./parts/characters/types";

/* ------------------------------------------------------------------ */
/* The 3D view of the home: puts the house, the furniture, the people   */
/* and the camera together, runs the one frame loop and turns taps into */
/* what the interface understands.                                      */
/* ------------------------------------------------------------------ */

/* Inspect mode: screenshot / capture tools get one small static frame
   and window.__READY__ = true instead of a running animation loop, so
   they can wait for the marker and capture immediately. It turns on
   automatically in a capture environment — an automated browser
   (navigator.webdriver), a headless user agent, a flag the capture
   harness injected on window, or an explicit ?inspect=1 (also
   capture/screenshot/audit/probe) parameter — not only via the
   parameter. ?inspect=0 opts back out. Normal browsing is untouched:
   full resolution, every item, every interaction. */
function detectInspectMode(): { inspect: boolean; reason: string } {
  if (typeof window === "undefined") return { inspect: false, reason: "none" };
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#\??/, ""));
  const param = (name: string) => params.get(name) ?? hashParams.get(name);
  if (param("inspect") === "0" || param("capture") === "0") {
    return { inspect: false, reason: "opt-out" };
  }
  for (const name of ["inspect", "capture", "screenshot", "audit", "probe"]) {
    const value = param(name);
    if (value === "1" || value === "true" || value === "yes" || value === "") {
      return { inspect: true, reason: `param:${name}` };
    }
  }
  const flags = window as unknown as Record<string, unknown>;
  for (const name of [
    "__CAPTURE__", "__SCREENSHOT__", "__INSPECT__", "__AUDIT__",
    "__PLAYWRIGHT__", "__PUPPETEER__", "_phantom", "callPhantom",
  ]) {
    if (flags[name]) return { inspect: true, reason: `flag:${name}` };
  }
  if (typeof navigator !== "undefined" && navigator.webdriver) {
    return { inspect: true, reason: "webdriver" };
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/HeadlessChrome|Headless|Playwright|Puppeteer|PhantomJS|Selenium|WebDriver/i.test(ua)) {
    return { inspect: true, reason: "headless-ua" };
  }
  return { inspect: false, reason: "none" };
}

const inspectDetection = detectInspectMode();
export const INSPECT_MODE = inspectDetection.inspect;
export const INSPECT_REASON = inspectDetection.reason;

if (INSPECT_MODE && typeof document !== "undefined") {
  // Freeze CSS motion too, so the captured frame is fully static:
  // no animation at all (not merely paused mid-pose), no transitions.
  document.documentElement.dataset.inspectMode = INSPECT_REASON;
  const style = document.createElement("style");
  style.textContent =
    "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}";
  document.head.appendChild(style);
}

function markInspectReady(detail = "") {
  const w = window as unknown as {
    __READY__?: boolean;
    __INSPECT_MODE__?: boolean;
    __READY_LOGGED__?: boolean;
    __INSPECT_READY_AT__?: number;
  };
  w.__READY__ = true;
  w.__INSPECT_MODE__ = true;
  // Declare the stable first frame as early as it exists: a DOM marker
  // and an event alongside the window flag, so capture tools can stop
  // waiting the moment the static frame is on screen.
  if (w.__INSPECT_READY_AT__ === undefined) {
    w.__INSPECT_READY_AT__ = performance.now();
  }
  document.documentElement.dataset.ready = "true";
  window.dispatchEvent(new CustomEvent("inspect-ready"));
  if (!w.__READY_LOGGED__) {
    w.__READY_LOGGED__ = true;
    // One verifiable line for the capture tool's console log.
    console.info(
      `[inspect] ready reason=${INSPECT_REASON}${detail ? ` ${detail}` : ""} frame=single __READY__=true`,
    );
  }
}

export type Focus3D = CameraFocus;
export type VacuumMode = "docked" | "cleaning" | "paused" | "manual";
export type VacuumRoom = "master" | "living" | "kitchen" | "leisure" | "guest" | "hall";
export interface VacuumState {
  mode: VacuumMode;
  room: VacuumRoom;
  /** In the units of the first floor plan, as saved; plan.ts turns them into world units. */
  x: number;
  y: number;
}
export type FitnessMode = "dumbbell" | "hoop" | "scale";
export type DrinkKind = "coffee-americano" | "coffee-latte" | "milktea" | "milktea-pearl" | "tea" | "wellness-tea";

/** Camera and view controls the interface can call. */
export interface HomeViewControls {
  rotate: (dYawDeg: number) => void;
  zoom: (factor: number) => void;
  /** Where the robot vacuum is right now, and whether it is on its way somewhere. */
  vacuum: () => { x: number; z: number; running: boolean } | null;
  /** Where something is on screen right now: CSS px from the top left corner of the view, just above it. Null when it is not on
      screen (behind the camera, well outside, or somewhere else). Cheap enough for every frame. */
  project: (t: TapTarget) => { x: number; y: number } | null;
}

export const OUTFITS: { id: OutfitId; label: string; tuan: string; shu: string; legs: string }[] = [
  { id: "home", label: "家居服", tuan: "#5b7fa6", shu: "#e58aa5", legs: "#5a4632" },
  { id: "outing", label: "出門裝", tuan: "#3fa7c9", shu: "#f2c14e", legs: "#3a4a6b" },
  { id: "sport", label: "運動裝", tuan: "#93ad8a", shu: "#ff8fab", legs: "#2e2e36" },
  // Pajamas are deep indigo / violet with indigo legs — deliberately far
  // from every day outfit (steel blue / pink home clothes included), so
  // night clothes never read as a paler version of the day clothes.
  { id: "pajamas", label: "睡衣", tuan: "#43307e", shu: "#8e6cc8", legs: "#5b4b9e" },
  { id: "formal", label: "正式裝", tuan: "#2e2e44", shu: "#a83a5a", legs: "#1c1c22" },
];

/** Weight in kg derived from each person's saved workout count. */
export function weightOf(kind: "tuan" | "shu", fit: number): number {
  const w = kind === "tuan" ? 70 - fit * 0.08 : 54 - fit * 0.06;
  return Math.round(Math.max(w, kind === "tuan" ? 62 : 47.5) * 10) / 10;
}


/* ---------------- the view ---------------- */

export interface House3DProps {
  scene: Scene3D;
  /** "follow", "free", "all", a room or an outing. */
  focus: Focus3D;
  /** Who the camera follows and who walks when the floor is tapped. */
  controlWho: Who;
  /** Raised by the interface when the view should go back to the person even though focus is "follow" already. */
  followNonce: number;
  /** The view changed by itself: a gesture let go of the person, or a room was tapped in the whole view. */
  onFocusChange: (focus: Focus3D) => void;
  /** Height of the panel over the bottom of the view, CSS px. */
  bottomInset?: number;
  viewRef?: RefObject<HomeViewControls | null>;
  /** Called once for every tap, with what the finger landed on and where (CSS px from the top left corner of the view). When it is
      given, none of the other tap callbacks is called and nothing opens or switches by itself. Two things stay with the view: in
      the whole view a tap zooms into the room, and a double tap on a person brings the opening view back. */
  onTarget?: (t: TapTarget, screen: { x: number; y: number }) => void;
  onPersonTap: (who: Who) => void;
  /** Called first for every tap that is not on a person. True: the tap only closed a panel. */
  onBackgroundTap?: () => boolean;
  /** Where the controlled person is: a room, or the place outside. */
  onRoomChange?: (room: RoomId | PlaceId) => void;
  /** Someone has reached the spot the scene names. */
  onArrive?: (who: Who, spot: SpotId) => void;
  /** World floor point. */
  onGroundClick: (x: number, z: number) => void;
  /** A piece without a button of its own was tapped; the person may walk over to it. */
  onItemTap?: (itemId: string, label: string) => void;
  night: boolean;
  vacuum: VacuumState;
  onVacuumClick: () => void;
  onSaleClick: (item: string) => void;
  onInteract: (label: string, line: string) => void;
  onTvClick: () => void;
  onPcClick: () => void;
  tvFilm: number;
  tvPlaying: boolean;
  /** Phone call / photo pose the couple should hold right now. */
  callState?: { phase: "ringing" | "talking" | "photo"; video: boolean } | null;
  pcMode: PcMode;
  fitness: { tuan: number; shu: number };
  onFitnessClick: (mode: FitnessMode) => void;
  onDrinkClick: (kind: "coffee" | "milktea" | "kettle") => void;
  drink: { kind: DrinkKind; phase: number } | null;
  onWellnessClick: (kind: "foot" | "cupping") => void;
  onLaundryClick: () => void;
  outfits: { tuan: OutfitId; shu: OutfitId };
  looks?: { tuan: Look | null; shu: Look | null };
  onWardrobeClick: () => void;
}

const PLACES: ReadonlySet<string> = new Set<PlaceId>(["it", "clinic", "tcm", "market", "pool", "gym", "travel", "play", "clothing", "jewelry", "estate", "hospital"]);
const isPlace = (f: string): f is PlaceId => PLACES.has(f);
/** Wider parts of the home that saved views may still name. */
const WINGS: Partial<Record<Focus3D, RoomId[]>> = {
  suite: ["master", "wardrobe", "masterBath"], living: ["livingRoom", "kitchen"], east: ["leisure", "guest", "guestBath"], bed: ["master"],
};
const HOME_RECT: Rect = [HOME.x1, HOME.z1, HOME.x2, HOME.z2];
/** What starts an activity by itself, so nobody is also sent walking to the piece. */
const STARTS_SOMETHING = new Set(["洗菜", "水槽水龍頭", "切菜區", "煮飯區", "電飯煲", "洗碗", "洗碗機", "大圓真皮轉椅", "大沙發", "陽台休閒椅"]);
const VIEW_FOV = 35;
/** Looking from the front door side, a little from the right. */
const OPEN_YAW = 12;
/** A little above the hips of someone standing: what the follow camera looks at. */
const WAIST = 0.74;
/** Two people at most this far apart are looked at together. */
const TOGETHER = 3.1;
/** After turning the view themselves people keep their angle for this long, whatever starts meanwhile. */
const OWN_ANGLE_MS = 60_000;
/** Spots where the inside or the front of the piece is what counts. */
const LOOKS_INTO = /^(door|window):|^(laundry|fridge|wardrobe)\.|^item:(washer|fridge|standing-mirror|wardrobe-\w+|guest-wardrobe|vanity-table|guest-vanity-table|dresser-master|guest-dresser|linen-cabinet|bath-cabinet|guest-cabinet|shoe-cabinet|bookshelf|bookshelf-master|leisure-shelf|buffet|sideboard|dressing-island)\./;
const FADE_MS = 170;
/** A place waits this long behind the veil for the other people there. */
const PEOPLE_MS = 700;
/** How near the controlled person must stand for the name of a piece to show. */
const NEAR = 1.2;

interface HomeView {
  set(p: House3DProps, was: House3DProps): void;
  rotate(deg: number): void;
  zoom(factor: number): void;
  vacuum(): { x: number; z: number; running: boolean } | null;
  project(t: TapTarget): { x: number; y: number } | null;
  tapNear(): void;
  dispose(): void;
}

function openHomeView(
  host: HTMLElement, veil: HTMLElement, near: HTMLButtonElement, layer: HTMLElement, latest: { current: House3DProps },
): HomeView {
  markStage("house-effect-start");
  /** For tests: a scene in place of the interface's own. */
  let forced: Scene3D | null = null;
  const props = () => latest.current;
  const stage: Stage = createStage(host, { inspect: INSPECT_MODE });
  const { scene: world3, camera } = stage;
  const canvas = stage.renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  const reduced = INSPECT_MODE || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

  let width = host.clientWidth || 1;
  let height = host.clientHeight || 1;
  let inset = props().bottomInset ?? 0;
  stage.resize(width, height);

  /* ---- what is there ---- */
  const homeGroup = new THREE.Group();
  homeGroup.name = "home";
  world3.add(homeGroup);
  const shell = buildShell();
  homeGroup.add(shell.group, shell.extras);
  let home: HomeBuild | null = null;
  let state: HomeState | null = null;
  let actors: Actors | null = null;
  let robot: Robot | null = null;
  /** What stands between the viewer and the people goes out of the way. */
  let clearing: Clearing | null = null;
  /** The home or the one place outside that is on screen. */
  let area: AreaId = "home";
  let place: PlaceBuild | null = null;

  /* ---- camera ---- */
  const start = HOME_ROOMS.find((r) => r.id === "livingRoom")!.rects[0]!;
  const anchor: FollowAnchor = {
    id: props().controlWho,
    primary: new THREE.Vector3((start[0] + start[2]) / 2, WAIST, (start[1] + start[3]) / 2),
    companion: new THREE.Vector3(),
  };
  const controlled = (): PersonActor | null => (actors ? actors[props().controlWho] : null);
  const isLying = (pose: string): boolean => ["sleep", "side", "prone", "spa"].includes(pose);
  /** The two are, or will be, side by side: the view takes both in. */
  const mateNear = (now: boolean): PersonActor | null => {
    const me = controlled();
    if (!actors || !me) return null;
    const mate = me === actors.tuan ? actors.shu : actors.tuan;
    if (mate.area !== me.area || mate.goal?.area !== me.goal?.area) return null;
    const [p, q] = now ? [me.pos, mate.pos] : [me.goal?.spot ?? me.pos, mate.goal?.spot ?? mate.pos];
    if (Math.hypot(p.x - q.x, p.z - q.z) > TOGETHER) return null;
    return area !== "home" || sameSpace(roomAt(p.x, p.z), roomAt(q.x, q.z)) ? mate : null;
  };
  /** 0..1: how much the view looks at the middle of the two instead of the one in focus. */
  let paired = 0;
  const height0 = (p: PersonActor): number => (p.seated && isLying(p.char.pose) ? Math.max(0.45, p.pos.y + 0.1) : p.pos.y + WAIST - (p.seated ? 0.12 : 0));
  const refreshAnchor = (): FollowAnchor => {
    const me = controlled();
    if (!actors || !me) return anchor;
    const mate = me === actors.tuan ? actors.shu : actors.tuan;
    anchor.id = me.who;
    anchor.primary.set(me.pos.x, height0(me), me.pos.z);
    if (paired > 0) anchor.primary.lerp(v2.set(mate.pos.x, height0(mate), mate.pos.z), 0.5 * paired * paired * (3 - 2 * paired));
    anchor.companion.copy(mate.pos);
    return anchor;
  };
  const v2 = new THREE.Vector3();
  const updatePair = (dt: number, snap: boolean): void => {
    const goal = mateNear(true) && !controlled()!.mover.moving ? 1 : 0;
    paired = snap ? goal : goal > paired ? Math.min(1, paired + dt / 0.7) : Math.max(0, paired - dt / 0.7);
  };
  const areaBounds = (): Rect => (place ? place.bounds : HOME_RECT);
  const rig = new HouseCameraController(camera, {
    anchor: refreshAnchor,
    viewport: () => ({ width, height }),
    clampTarget: (t) => {
      const [x1, z1, x2, z2] = areaBounds();
      t.x = Math.min(x2 - 0.4, Math.max(x1 + 0.4, t.x));
      t.z = Math.min(z2 - 0.4, Math.max(z1 + 0.4, t.z));
      t.y = Math.min(1.2, Math.max(0, t.y));
      return t;
    },
    onFocusChange: (f) => props().onFocusChange(f),
  });
  rig.setBottomInset(inset);

  const framingFor = (f: Focus3D): CameraFraming => {
    if (isPlace(f)) {
      const { target, dist, yawDeg, pitchDeg } = getPlace(f).framing;
      return { target: target.clone(), dist, yawDeg, pitchDeg, fov: VIEW_FOV };
    }
    const screen = { width, height, inset, bars: Math.min(150, height * 0.22) };
    const tall = width / Math.max(1, height - inset * 0.7) < 0.9;
    // a phone held upright: look along the long side of the house, so it fills the screen
    if (f === "all") return fitBox(HOME_RECT, 1, { yawDeg: tall ? 90 : 12, pitchDeg: tall ? 60 : 50, fov: VIEW_FOV }, screen, 0.97);
    const ids: readonly string[] = WINGS[f] ?? [f];
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const room of HOME_ROOMS) {
      if (!ids.includes(room.id)) continue;
      for (const [x1, z1, x2, z2] of room.rects) {
        box[0] = Math.min(box[0], x1);
        box[1] = Math.min(box[1], z1);
        box[2] = Math.max(box[2], x2);
        box[3] = Math.max(box[3], z2);
      }
    }
    // from the front, or along the long side when that brings the room closer
    const views = (tall ? [14, 80] : [14]).map((yawDeg) => fitBox(box, 1, { yawDeg, pitchDeg: tall ? 54 : 48, fov: VIEW_FOV }, screen, 1.04));
    return views.reduce((a, b) => (b.dist < a.dist * 0.93 ? b : a));
  };
  const limitZoom = (): void => rig.setFurthest(Math.max(40, framingFor("all").dist * 1.12));
  const applyFocus = (f: Focus3D, snap = false, notify = false): void => {
    if (f === "follow") {
      rig.enterFollow(snap || reduced, notify);
      if (snap || reduced) openOn();
      else viewOn();
    }
    else if (f === "free") rig.enterFree(notify);
    else if (f === "all") rig.enterWhole(framingFor(f), snap || reduced, notify);
    else rig.enterPreset(f, framingFor(f), snap || reduced, notify);
    publish(performance.now(), true);
  };

  /* ---- out of the way ---- */
  let homeClearing: Clearing | null = null;
  let lamps: HomeLamps | null = null;
  /** Materials the home uses. */
  const atHome = new Set<THREE.Material>();
  const clearings = new WeakMap<PlaceBuild, Clearing>();
  /** Which piece of the place each of its tap boxes belongs to. */
  const blockOfTap = new WeakMap<PlaceTap, Block | null>();
  const clearingOf = (p: PlaceBuild): Clearing => {
    let c = clearings.get(p);
    if (!c) {
      const blocks = placeBlocks(p.group);
      clearings.set(p, (c = new Clearing(blocks, p.walls)));
      for (const tap of p.taps) blockOfTap.set(tap, under(tap.box, blocks));
      cuts(p.group, atHome);
    }
    return c;
  };
  const eyes = [0, 1, 2].map((): Seen => ({ x: 0, z: 0, head: 1.2, middle: 0.7 }));
  const inView: Seen[] = [];
  const clearView: ClearView = { cam: camera.position, target: rig.target, whole: false, room: null, rects: [], people: inView, users: [], using: [] };
  const users: THREE.Vector3[] = [];
  /** In front of the two: what they work with. */
  const using: { x: number; z: number }[] = [];
  const workplace = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  const works = (pose: string): boolean => pose === "stand" || pose === "sit" || pose === "crouch";
  /** Who must stay visible: in the follow view the person in focus and whoever is with them. */
  const watched = (): Seen[] => {
    const me = controlled();
    inView.length = 0;
    if (!actors || !me || rig.mode !== "follow") return inView;
    for (const [i, p] of actors.people.entries()) {
      if (p.area !== area || (p !== me && p.pos.distanceTo(me.pos) > TOGETHER + 0.6)) continue;
      const q = eyes[i]!;
      const top = p.char.headTop(v).y;
      q.x = v.x;
      q.z = v.z;
      q.head = top - 0.3;
      q.middle = p.pos.y + (top - p.pos.y) * 0.5;
      inView.push(q);
    }
    if (area === "home" && me.goal?.chase === "cat" && actors.cat.pos.distanceTo(me.pos) < TOGETHER) {
      const q = eyes[2]!;
      const { x, y, z } = actors.cat.pos;
      q.x = x;
      q.z = z;
      q.head = y + 0.34;
      q.middle = y + 0.16;
      inView.push(q);
    }
    return inView;
  };
  /** Where the other people of a place are: a bed someone lies in stays. They come one by one, so it is looked up now and then. */
  const strangers: THREE.Vector3[] = [];
  let lookAgain = 0;
  let lookedIn: PlaceBuild | null = null;
  const others = (dt: number): THREE.Vector3[] => {
    lookAgain -= dt;
    if (lookAgain > 0 && lookedIn === place) return strangers;
    lookAgain = 1;
    lookedIn = place;
    strangers.length = 0;
    place?.group.traverse((o) => { if (o.name === "pick" && o.parent) strangers.push(new THREE.Vector3().setFromMatrixPosition(o.parent.matrixWorld)); });
    return strangers;
  };
  const clearTheView = (dt: number, snap: boolean): void => {
    if (!clearing) return;
    clearView.target = rig.target;
    clearView.whole = area === "home" && shell.wholeView();
    clearView.room = area === "home" ? shell.focusRoom() : null;
    clearView.rects = roomRects(clearView.room);
    clearView.people = watched();
    users.length = 0;
    using.length = 0;
    if (actors) {
      for (const p of actors.people) if (p.area === area) users.push(p.pos);
      actors.people.forEach((p, i) => {
        if (area !== "home" || p.phase !== "there" || !p.goal || !works(p.goal.pose)) return;
        const at = workplace[i]!;
        at.x = p.goal.spot.x + Math.sin(p.goal.spot.facing) * 0.55;
        at.z = p.goal.spot.z + Math.cos(p.goal.spot.facing) * 0.55;
        using.push(at);
      });
      if (area === "home") users.push(actors.cat.pos);
      else for (const o of others(dt)) users.push(o);
    }
    clearView.users = users;
    clearView.using = using;
    clearing.update(dt, clearView, snap);
  };

  /** The best side to look from at whoever is in focus, at the place they are at or on their way to. */
  const lookOut = new THREE.Vector3();
  let tried: PlaceView | null = null; // tests only
  const chooseYaw = (now: number): number => {
    const me = controlled();
    if (!me?.goal || !actors) return now;
    const mate = mateNear(false);
    const subjects: Subject[] = [];
    const seen: Seen[] = [];
    const using: { x: number; z: number }[] = [];
    const home = me.goal.area === "home";
    let far = 0;
    for (const p of mate ? [me, mate] : [me]) {
      const { spot } = p.goal!;
      // down beside libie, though the place itself is one to stand at
      const pose = p.goal!.chase === "cat" && p.goal!.pose === "stand" && actors.cat.pos.y < 0.35 ? "crouch" : p.goal!.pose;
      const lying = isLying(pose) && pose !== "spa"; // in the tub they lean back and look over their feet
      const top = isLying(pose) ? spot.y + 0.35 : pose === "stand" ? spot.y + 1.2 : spot.y + (p.goal!.chase === "cat" ? 0.82 : 0.66);
      subjects.push({ x: spot.x, z: spot.z, head: top, facing: spot.facing, lying, into: home && LOOKS_INTO.test(p.goal!.key) });
      if (works(pose)) using.push({ x: spot.x + Math.sin(spot.facing) * 0.55, z: spot.z + Math.cos(spot.facing) * 0.55 });
      // busy with something in front, the head comes forward and down
      const lean = works(pose) && home ? (pose === "crouch" ? 0.28 : 0.14) : 0;
      seen.push({ x: spot.x + Math.sin(spot.facing) * lean, z: spot.z + Math.cos(spot.facing) * lean, head: top - lean * 0.6, middle: spot.y + (top - spot.y) * 0.6 });
    }
    const cat = home && me.goal.chase === "cat" ? actors.cat.rest() : null;
    if (cat) seen.push({ x: cat.x, z: cat.z, head: cat.y + 0.34, middle: cat.y + 0.16 });
    const [a, b] = subjects;
    if (b) far = Math.hypot(a!.x - b.x, a!.z - b.z);
    lookOut.set(b ? (a!.x + b.x) / 2 : a!.x, WAIST, b ? (a!.z + b.z) / 2 : a!.z);
    const reach = THREE.MathUtils.clamp(0.7 + far * 0.22, 1, 1.35);
    // the places outside know their good sides
    const known = tried ?? (home || !place ? null : place.view(me.goal.key.slice(me.goal.key.indexOf("/") + 1)));
    rig.setFollowDistance(reach * (known?.dist ?? 1), known?.pitchDeg);
    if (known?.yawDeg !== undefined) return known.yawDeg;
    const lens = { dist: FOLLOW_DIST * reach, pitchDeg: FOLLOW_PITCH_DEG, fov: FOLLOW_FOV, aspect: width / Math.max(1, height) };
    return bestYaw(subjects, lookOut, lens, now, home ? homeClearing : place ? clearingOf(place) : null, { home, seen, using, prefer: home ? undefined : OPEN_YAW, small: cat }).yaw;
  };
  /** A fresh follow view. */
  const openOn = (): void => {
    const yaw = chooseYaw(OPEN_YAW);
    rig.enterFollow(true, false, true, yaw);
  };
  /** Someone in focus settles somewhere: the view turns to them once, unless the user has just chosen an angle. */
  const viewOn = (): void => {
    if (rig.mode !== "follow" || rig.turnedAgo < OWN_ANGLE_MS) return;
    rig.glideTo(chooseYaw(rig.yaw));
  };

  /* ---- which area is on screen ---- */
  const wantedArea = (): AreaId => {
    const f = rig.focus;
    if (f === "follow") return controlled()?.wantsArea ?? area;
    if (isPlace(f)) return f;
    return f === "free" ? area : "home";
  };
  const showArea = (next: AreaId): void => {
    area = next;
    stage.setLamps(true);
    if (place) world3.remove(place.group);
    place = next === "home" ? null : getPlace(next);
    if (place) {
      world3.add(place.group);
      actors?.placeBuilt(place.id, state?.roundSofaAngle());
    }
    homeGroup.visible = next === "home";
    if (actors) for (const p of actors.people) p.char.root.visible = p.area === next;
    clearing = place ? clearingOf(place) : homeClearing;
  };
  /* The veil: covers the opening, and going out or coming home, so nobody flies across the map and
     nobody sees a place being put together. */
  let veiled: "no" | "closing" | "shut" = "no";
  let shutAt = 0;
  const lower = (text: string): void => {
    if (veiled !== "no") return;
    veil.textContent = text;
    veil.style.transition = `opacity ${FADE_MS}ms ease-out`;
    veil.style.opacity = "1";
    veiled = "closing";
    shutAt = performance.now() + (reduced ? 0 : FADE_MS + 20);
  };
  const lift = (): void => {
    veil.style.transition = "opacity 340ms ease-in";
    veil.style.opacity = "0";
    veiled = "no";
    // gone from the page too, or whoever reads its text would think the home is still loading
    window.setTimeout(() => { if (veiled === "no") veil.textContent = ""; }, 400);
  };
  /** Someone on screen goes elsewhere, or the view does. The scene itself is applied behind the veil. */
  let waitingScene: Scene3D | null = null;
  const areaOf = (spot: string): AreaId => (spot.includes("/") && !spot.startsWith("item:") ? (spot.slice(0, spot.indexOf("/")) as PlaceId) : "home");
  const wantsVeil = (): boolean => {
    if (!waitingScene && wantedArea() !== area) return true;
    const p = props();
    const f = rig.focus;
    const walk = p.scene.walk?.[p.controlWho];
    const mine = typeof walk === "object" || walk?.startsWith("visitor:") ? null : areaOf(walk ?? p.scene[p.controlWho].spot);
    const next = f === "follow" ? (mine ?? area) : isPlace(f) ? f : f === "free" ? area : "home";
    return next !== area;
  };
  const passVeil = (nowMs: number): void => {
    if (veiled === "no") {
      if (!wantsVeil()) return;
      lower(area === "home" ? "出門囉…" : "在路上…");
      return;
    }
    if (nowMs < shutAt) return;
    veiled = "shut";
    if (waitingScene) {
      actors!.setScene(waitingScene);
      waitingScene = null;
    }
    actors!.travel(state!.roundSofaAngle());
    const next = wantedArea();
    if (next !== area) {
      showArea(next);
      const f = rig.focus;
      if (f === "follow") openOn();
      else if (f !== "free") applyFocus(f, true);
      snapCamera = true;
      return; // let it be drawn once behind the veil
    }
    // the other people: as many as fit in while the veil is down anyway, the rest walk in one by one
    if (place && !place.prepare() && nowMs - shutAt < PEOPLE_MS) return;
    lift();
  };
  let snapCamera = true;
  let asleep = false;

  /* ---- camera numbers for the check tools ---- */
  let publishedAt = -Infinity;
  const publish = (nowMs: number, force = false): void => {
    if (!force && nowMs - publishedAt < 200) return;
    publishedAt = nowMs;
    const readout = rig.readout(nowMs);
    (window as unknown as { __HOME_CAMERA__?: CameraReadout }).__HOME_CAMERA__ = readout;
    document.documentElement.dataset.camera = JSON.stringify(readout);
    host.dataset.cameraMode = readout.mode;
    host.dataset.cameraFocus = readout.focus;
    if (!host.dataset.driveViewBound) {
      host.dataset.driveViewBound = "1";
      window.addEventListener("drive-view", (e) => {
        const v = (e as CustomEvent).detail as string;
        rig.setDriveView(v === "inside");
      });
    }
    host.dataset.cameraFollowTarget = readout.followTarget;
  };

  /* ---- names ---- */
  const labels = new Labels(layer, reduced);
  const v = new THREE.Vector3();
  let catNamed = 0;
  const onScreenPx = (p: THREE.Vector3): [number, number] => {
    p.project(camera);
    return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height];
  };
  const placeNames = (dt: number): void => {
    if (!actors) return;
    const unitPx = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const whole = area === "home" && shell.wholeView();
    for (const [i, p] of actors.people.entries()) {
      const q = labels.heads[i]!;
      const d = p.char.headTop(v).distanceTo(camera.position);
      // close up everybody knows who it is
      q.on = p.area === area && d > 4.2;
      if (!q.on) continue;
      q.depth = d;
      q.r = (0.27 * unitPx) / d;
      v2.copy(v);
      v2.y -= 0.3;
      [q.x, q.y] = onScreenPx(v);
      [q.faceX, q.faceY] = onScreenPx(v2);
    }
    // libie's name shows for a moment when she is tapped
    catNamed = Math.max(0, catNamed - dt);
    const c = labels.catHead;
    c.on = catNamed > 0 && area === "home";
    if (c.on) {
      actors.cat.char.headTop(v);
      v.y += 0.05;
      [c.x, c.y] = onScreenPx(v);
    }
    labels.update(dt, camera, width, height, whole, c.on);
  };

  /* ---- the ring where someone was sent ---- */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.2, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.name = "walk-target";
  ring.visible = false;
  ring.renderOrder = 5;
  world3.add(ring);
  let ringLife = 0;
  const markFloor = (x: number, z: number): void => {
    ring.position.set(x, 0.045, z);
    ringLife = 1;
  };
  const updateRing = (dt: number): void => {
    ring.visible = ringLife > 0;
    if (!ring.visible) return;
    ringLife = Math.max(0, ringLife - dt / 1.1);
    const k = 1 - ringLife;
    ring.scale.setScalar(0.6 + 0.75 * (1 - (1 - k) ** 3));
    (ring.material as THREE.MeshBasicMaterial).opacity = Math.min(1, ringLife * 1.6) * 0.9;
  };

  /* ---- the name of the piece one is standing at ---- */
  let nearItem: HomeItem | null = null;
  let nearCheck = 0;
  const findNear = (): HomeItem | null => {
    const me = controlled();
    if (!home || !me || area !== "home" || !me.idle || rig.mode !== "follow" || inset > 0 || veiled !== "no") return null;
    let best: HomeItem | null = null;
    let bestD = NEAR;
    const { x, z } = me.pos;
    const room = roomAt(x, z);
    const fx = Math.sin(me.char.root.rotation.y);
    const fz = Math.cos(me.char.root.rotation.y);
    for (const id in home.items) {
      const it = home.items[id]!;
      if (!it.label || it.room !== room || !it.piece.visible) continue;
      let d = it.solid.length ? Infinity : Math.hypot(it.x - x, it.z - z);
      for (const r of it.solid) d = Math.min(d, Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3])));
      if (d > NEAR) continue;
      // what one is looking at counts as closer
      const dx = it.x - x;
      const dz = it.z - z;
      d += 0.35 * (1 - (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1));
      if (d < bestD && !clearing?.isGone(id)) { bestD = d; best = it; }
    }
    return best;
  };
  const updateNear = (dt: number): void => {
    nearCheck -= dt;
    if (nearCheck <= 0) {
      nearCheck = 0.25;
      const next = findNear();
      if (next !== nearItem) {
        nearItem = next;
        if (next) near.firstElementChild!.textContent = next.label;
        near.style.display = next ? "flex" : "none";
        near.style.opacity = next ? "1" : "0";
        near.style.pointerEvents = next ? "auto" : "none";
        near.tabIndex = next ? 0 : -1;
      }
    }
    if (!nearItem) return;
    v.set(nearItem.x, nearItem.y + Math.min(1.5, nearItem.piece.userData.piece.height) + 0.12, nearItem.z).project(camera);
    const x = THREE.MathUtils.clamp(((v.x + 1) / 2) * width, 56, width - 56);
    const y = THREE.MathUtils.clamp(labels.clearOf(x, ((1 - v.y) / 2) * height, near.offsetWidth, 26), 96, height - 120);
    near.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -35px)`;
  };

  /* ---- taps ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const aim = (x: number, y: number): void => {
    const box = canvas.getBoundingClientRect();
    ndc.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
    ray.setFromCamera(ndc, camera);
  };
  const tagged = (o: THREE.Object3D | null, key: string): THREE.Object3D | null => {
    for (let q = o; q; q = q.parent) if (q.userData[key] !== undefined) return q;
    return null;
  };
  const floorPointAt = (px: number, py: number): Point | null => {
    ray.setFromCamera(ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2), camera);
    return floorPoint();
  };
  const floorPoint = (): Point | null => {
    const { origin, direction } = ray.ray;
    if (direction.y > -0.01) return null;
    const k = -origin.y / direction.y;
    return [origin.x + direction.x * k, origin.z + direction.z * k];
  };
  type Hit = { d: number } & ({ who: Who } | { cat: true } | { item: string } | { door: string; label: string } | { thing: string });
  const hitAt = (x: number, y: number, livingOnly = false): Hit | null => {
    aim(x, y);
    let best: Hit | null = null;
    const closer = (hit: Hit) => { if (!best || hit.d < best.d) best = hit; };
    if (actors) {
      for (const p of actors.people) {
        if (p.area !== area) continue;
        const h = ray.intersectObjects(p.char.pickTargets, false)[0];
        if (h) closer({ d: h.distance, who: p.who });
      }
      if (area === "home") {
        const h = ray.intersectObjects(actors.cat.char.pickTargets, false)[0];
        if (h) closer({ d: h.distance, cat: true });
      }
    }
    if (livingOnly) return best;
    if (place) {
      let person: Hit | null = null;
      for (const tap of place.taps) {
        const at = ray.ray.intersectBox(tap.box, v);
        if (!at) continue;
        const d = at.distanceTo(ray.ray.origin);
        // tapping somebody means them, not the machine or zone around them
        if (tap.label.startsWith("npc:")) { if (!person || d < person.d) person = { d, thing: tap.label }; }
        else closer({ d, thing: tap.label });
      }
      return person ?? best;
    }
    for (const h of home ? ray.intersectObjects(home.tapTargets, true) : []) {
      const o = tagged(h.object, "item");
      if (!o || !home!.items[String(o.userData.item)]?.piece.visible) continue;
      closer({ d: h.distance, item: String(o.userData.item) });
      break;
    }
    const h = ray.intersectObjects(shell.tapTargets, true)[0];
    const door = h && tagged(h.object, "door");
    if (h && door) closer({ d: h.distance, door: String(door.userData.door), label: String(door.userData.label ?? "") });
    return best;
  };

  /** A door someone knocked on stays open for a moment: it thinks a body is standing there. */
  const visitor = new THREE.Vector3(0, -50, 0);
  let visitorLeft = 0;
  const openDoor = (id: string): void => {
    for (const w of WALLS) {
      const o = w.openings.find((q) => q.id === id);
      if (!o) continue;
      const mid = (o.from + o.to) / 2;
      visitor.set(w.axis === "x" ? mid : w.at, 0, w.axis === "x" ? w.at : mid);
      visitorLeft = 2.4;
    }
  };
  const lastTap: { who: Who | null; at: number; x: number; y: number } = { who: null, at: 0, x: 0, y: 0 };
  const tapPerson = (who: Who): void => {
    actors?.[who].char.hop();
    props().onPersonTap(who);
  };

  /* What was touched, for an interface that wants one answer for every tap. */
  const taps = createTaps({
    camera,
    get width() { return width; },
    get height() { return height; },
    get area() { return area; },
    get actors() { return actors; },
    get home() { return home; },
    shell,
    get place() { return place; },
    get clearing() { return clearing; },
    get robot() { return robot?.pose ?? null; },
    stays: BODY,
    goneOutside: (tap) => {
      const b = blockOfTap.get(tap);
      // of a parasol only the top goes
      return !!b && clearing?.isGone(b.id) === true && (b.above === undefined || tap.box.min.y > b.above - 0.3);
    },
    lineOf: (item, key, label) => {
      const says = (state as (HomeState & { line?(id: string): string | undefined }) | null)?.line;
      return (key !== item.id && says?.call(state, key)) || says?.call(state, item.id) || item.line || item.opens?.[0] || label;
    },
  });
  /** For tests: listens as if the interface had given onTarget. */
  let probe: House3DProps["onTarget"] | null = null;
  const listener = (): House3DProps["onTarget"] => probe ?? props().onTarget;
  /** The floor a tap sends someone to. A tap on the garden means the nearest edge of the room one looks into, not a room
      that happens to lie closer. */
  const floorTarget = (px: number, py: number): Extract<TapTarget, { kind: "floor" }> | null => {
    if (!actors) return null;
    const at = taps.floor(px, py) ?? [rig.target.x, rig.target.z];
    let rects: readonly Rect[] = [areaBounds()];
    if (area === "home" && !roomAt(at[0], at[1])) {
      const looked = roomAt(rig.target.x, rig.target.z);
      rects = HOME_ROOMS.find((r) => r.id === looked)?.rects ?? rects;
    }
    let near: Point = at;
    let best = Infinity;
    for (const [x1, z1, x2, z2] of rects) {
      const q: Point = [THREE.MathUtils.clamp(at[0], x1, x2), THREE.MathUtils.clamp(at[1], z1, z2)];
      const d = Math.hypot(q[0] - at[0], q[1] - at[1]);
      if (d < best) { best = d; near = q; }
    }
    const [x, z] = actors.world.area(area).nav.nearestOpen(near) ?? near;
    return { kind: "floor", x, z };
  };
  const targetAt = (px: number, py: number, keep = false): TapTarget | null => {
    const named = labels.personAt(px, py); // names lie on top of everything
    if (named !== null && actors) return { kind: "person", who: actors.people[named]!.who };
    return taps.at(px, py, keep) ?? floorTarget(px, py);
  };
  let zoomedAt = -Infinity;
  const tapTarget = (px: number, py: number): void => {
    if (!ready || !actors || veiled !== "no") return; // nothing to be seen that could be meant
    const now = performance.now();
    const t = targetAt(px, py, true);
    // the first tap may have moved the view already: the same place counts, not the same body
    const again = now - lastTap.at < 380 && Math.hypot(px - lastTap.x, py - lastTap.y) < 30;
    const who = t?.kind === "person" ? t.who : again ? lastTap.who : null;
    const twice = who !== null && who === lastTap.who && now - lastTap.at < 380;
    lastTap.who = twice ? null : who;
    lastTap.at = now;
    lastTap.x = px;
    lastTap.y = py;
    if (twice) {
      rig.enterFollow(false, true, true, chooseYaw(rig.yaw));
      rig.glideTo(rig.yaw);
      return;
    }
    if (rig.isWhole) {
      const at = floorPointAt(px, py);
      const body = t?.kind === "person" ? actors[t.who].pos : null;
      const room = labels.roomAt(px, py) ?? (body && roomAt(body.x, body.z)) ?? (at && roomAt(at[0], at[1]));
      if (room) applyFocus(room, false, true);
      zoomedAt = now;
      return;
    }
    if (!t || now - zoomedAt < 380) return; // the second half of a double tap on a room
    if (t.kind === "person") (actors as Actors & { greet?(who: Who): void }).greet?.(t.who);
    else if (t.kind === "cat") {
      const { char, pos } = actors.cat;
      if (!char.action && pos.y < 0.05) char.hop();
      catNamed = 2.5;
    } else if (t.kind === "floor") markFloor(t.x, t.z);
    // the door they stand at already: the other way round
    if ((t.kind === "door" || t.kind === "window") && actors) actors.tapAgain(t.id);
    listener()?.(t, { x: px, y: py });
  };
  const useItem = (id: string): void => {
    const item = home?.items[id];
    if (!item) return;
    const tell = listener();
    if (tell) {
      const t = taps.item(id);
      if (!t) return;
      // the button stays in view when its piece is not
      const button = near.getBoundingClientRect();
      const box = canvas.getBoundingClientRect();
      const at = button.width ? { x: button.left + button.width / 2 - box.left, y: button.top + button.height / 2 - box.top } : { x: width / 2, y: height / 2 };
      tell(t, taps.project(t) ?? at);
      return;
    }
    const p = props();
    const { label } = item;
    const line = state?.tap(id) ?? label;
    if (id === "vacuum" || id === "vacuum-dock") p.onVacuumClick();
    else if (id.startsWith("sale-") || label.startsWith("待售")) p.onSaleClick(SALE_NAME[id] ?? label.replace(/^待售[\s·:：]*/, ""));
    else if (label === "客廳電視") p.onTvClick();
    else if (label === "書桌電腦") p.onPcClick();
    else if (label === "啞鈴") p.onFitnessClick("dumbbell");
    else if (label === "呼啦圈") p.onFitnessClick("hoop");
    else if (label === "體重秤") p.onFitnessClick("scale");
    else if (label === "咖啡機") p.onDrinkClick("coffee");
    else if (label === "奶茶站") p.onDrinkClick("milktea");
    else if (label === "燒水器") p.onDrinkClick("kettle");
    else if (label === "泡腳盆") p.onWellnessClick("foot");
    else if (label === "拔罐") p.onWellnessClick("cupping");
    else if (label === "洗衣機" || label === "晾衣架" || label === "髒衣籃") p.onLaundryClick();
    else if (label === "衣帽間櫃門") p.onWardrobeClick();
    else {
      if (label) p.onInteract(label, line);
      if (item.piece.userData.piece.anchors.length && !STARTS_SOMETHING.has(label)) p.onItemTap?.(id, label);
    }
  };
  const onTap = (x: number, y: number): void => {
    const p = props();
    const box = canvas.getBoundingClientRect();
    const px = x - box.left;
    const py = y - box.top;
    if (listener()) {
      tapTarget(px, py);
      return;
    }
    // names lie on top of everything
    const named = labels.personAt(px, py);
    let who: Who | null = named === null || !actors ? null : actors.people[named]!.who;
    let hit = who ? null : hitAt(x, y);
    if (!who && !hit) {
      // a fingertip is wider than a point: look around it for someone small
      for (let k = 0; k < 6 && !hit; k++) hit = hitAt(x + Math.sin(k * 1.047) * 13, y + Math.cos(k * 1.047) * 13, true);
      aim(x, y);
    }
    if (hit && "who" in hit) who = hit.who;
    if (who) {
      const now = performance.now();
      const twice = who === lastTap.who && now - lastTap.at < 380;
      lastTap.who = twice ? null : who;
      lastTap.at = now;
      if (twice) {
        // the second tap brings the opening view back
        rig.enterFollow(false, true, true, chooseYaw(rig.yaw));
        rig.glideTo(rig.yaw);
      } else tapPerson(who);
      return;
    }
    lastTap.who = null;
    if (p.onBackgroundTap?.()) return;
    if (rig.isWhole) {
      const at = floorPoint();
      const room = labels.roomAt(px, py) ?? (at && roomAt(at[0], at[1]));
      if (room) applyFocus(room, false, true);
      return;
    }
    if (hit && "cat" in hit) {
      actors!.cat.char.hop();
      catNamed = 2.5;
      p.onInteract("libie", "libie 跳起來蹭你，擼擼牠");
      return;
    }
    if (hit && "item" in hit) {
      useItem(hit.item);
      return;
    }
    if (hit && "thing" in hit) {
      p.onInteract(hit.thing, place!.tap(hit.thing) || hit.thing);
      return;
    }
    if (hit && "door" in hit) {
      openDoor(hit.door);
      if (hit.label) {
        p.onInteract(hit.label, `${hit.label}打開了`);
        return;
      }
    }
    const at = hit && "door" in hit ? ([visitor.x, visitor.z] as Point) : floorPoint();
    const me = controlled();
    if (!at || !me || !actors) return;
    const [x1, z1, x2, z2] = areaBounds();
    if (at[0] < x1 - 1 || at[0] > x2 + 1 || at[1] < z1 - 1 || at[1] > z2 + 1) return;
    const free = actors.world.area(area).nav.nearestOpen(at);
    if (!free) return;
    markFloor(free[0], free[1]);
    p.onGroundClick(free[0], free[1]);
  };
  const detach = attachGestures(canvas, rig, {
    tap: onTap,
    change: () => { if (INSPECT_MODE) redraw(); },
    end: () => {
      // close in on part of the house and it becomes the free view: taps mean things again
      if (rig.mode === "whole" && rig.zoom > 2) rig.enterFree();
      publish(performance.now(), true);
    },
  });

  /* ---- one frame ---- */
  const movers: THREE.Vector3[] = [];
  const bodies: Body[] = [];
  const shellInput = { camera: camera.position, target: rig.target, mode: rig.mode, movers, night: props().night, snap: false };
  const stateInput: HomeStateInput & { using: Record<Who, Using | null> } = {
    using: { tuan: null, shu: null }, scene: props().scene, arrived: { tuan: false, shu: false, cat: false }, visiting: { tuan: null, shu: null }, night: props().night,
    tvFilm: 0, tvPlaying: false, pcMode: "work", fitness: props().fitness, drink: null, vacuum: null, camera: camera.position,
  };
  let t = 0;
  let room: RoomId | PlaceId | null = null;
  const reached: Record<Who, string> = { tuan: "", shu: "" };
  let settledAt = "";
  const move = (dt: number): void => {
    t += dt;
    if (!actors || !home || !state) return;
    // small steps, so a slow phone gets the same walk with fewer pictures
    const n = Math.max(1, Math.ceil(dt / 0.05));
    const p = props();
    actors.setTvMood(p.tvPlaying && p.scene.things.tv ? TV_CHANNELS[p.tvFilm]?.mood ?? null : null);
    actors.setCall(p.callState ?? null);
    actors.leading = p.controlWho;
    for (let i = 0; i < n; i++) {
      actors.update(dt / n, state.roundSofaAngle());
      robot?.update(dt / n, bodies);
    }
    stateInput.scene = p.scene;
    stateInput.arrived.tuan = actors.tuan.arrived;
    stateInput.arrived.shu = actors.shu.arrived;
    stateInput.arrived.cat = actors.cat.arrived;
    stateInput.visiting.tuan = actors.tuan.visiting;
    stateInput.visiting.shu = actors.shu.visiting;
    stateInput.using.tuan = actors.tuan.using;
    stateInput.using.shu = actors.shu.using;
    stateInput.night = p.night;
    stateInput.tvFilm = p.tvFilm;
    stateInput.tvPlaying = p.tvPlaying;
    stateInput.pcMode = p.pcMode;
    stateInput.fitness = p.fitness;
    stateInput.drink = p.drink;
    stateInput.vacuum = robot?.pose ?? null;
    state.update(dt, t, stateInput);
    const me = actors[p.controlWho];
    const now = me.area === "home" ? roomAt(me.pos.x, me.pos.z) : me.area;
    if (now && now !== room) p.onRoomChange?.(now);
    room = now;
    // about to settle at the place of an activity: time for the one turn to a good angle
    const heading = me.goal && !me.onErrand && !me.goal.key.startsWith("floor:") && me.at?.key === me.goal.key && (me.phase !== "walking" || me.mover.left < 1.1) ? (me.goal.chase ? `${me.goal.key}#${me.goal.rev}` : me.goal.key) : "";
    if (heading && heading !== settledAt) viewOn();
    if (heading || me.goal?.key.startsWith("floor:")) settledAt = heading;
    for (const q of actors.people) {
      const spot = q.arrived ? q.at!.key : "";
      if (spot && spot !== reached[q.who]) p.onArrive?.(q.who, spot as SpotId);
      reached[q.who] = spot;
    }
  };
  const draw = (dt: number, nowMs: number): void => {
    if (actors && ready) {
      if (veiled !== "no" || wantsVeil()) passVeil(nowMs);
      else if (actors.travelling) {
        // the other one goes out or comes home; nobody is looking there
        actors.travel(state!.roundSofaAngle());
        showArea(area);
      }
    }
    const still = snapCamera || reduced;
    updatePair(dt, still);
    rig.update(dt, nowMs, still);
    snapCamera = false;
    camera.updateMatrixWorld();
    if (area === "home") {
      visitorLeft -= dt;
      if (visitorLeft <= 0) visitor.y = -50;
      shellInput.target = rig.target;
      shellInput.mode = rig.mode;
      shellInput.night = props().night;
      shellInput.snap = still;
      shell.update(dt, t, shellInput);
      if (lamps) {
        if (still) lamps.settle();
        lamps.night.update(t, SKY.night.value);
      }
    } else place?.update(dt, t, props().night);
    /* Lights-out night belongs to the home bed only: leaving home (or
       waking) restores the lamps and the normal night mood at once, so
       an outing never stays in the deep asleep dark. */
    if (lamps) {
      const wantAsleep = area === "home" && props().scene.things.sleeping;
      if (wantAsleep !== asleep) {
        asleep = wantAsleep;
        lamps.lightsOut(asleep ? 0.03 : 1);
        stage.setAsleep(asleep);
      }
    }
    clearTheView(dt, still);
    updateRing(dt);
    placeNames(dt);
    updateNear(dt);
    publish(nowMs);
    stage.update(dt, t, rig.target, rig.distance);
    stage.render();
  };

  /* ---- loading, a piece per frame ---- */
  const wear = (): void => {
    const { outfits, fitness, looks } = props();
    for (const p of actors?.people ?? []) {
      actors!.dress(p.who, outfits[p.who], looks?.[p.who] ?? null);
      p.char.setWeight(weightOf(p.who, fitness[p.who]));
    }
  };
  let world: World | null = null;
  let tuan: PersonActor | null = null;
  let shu: PersonActor | null = null;
  let clothes = 0;
  /** Extra work waits until this moment. */
  let quietFrom = 0;
  /** The home can be seen. */
  let shown = false;
  let building: ReturnType<typeof furnishSteps> | null = null;
  /** Everybody and everything is in place; what is left is preparation nobody sees. */
  let ready = false;
  const loaded = (percent: number): void => { veil.textContent = `小團和小鼠的小家載入中 ${Math.round(percent)}%`; };
  const steps: (() => boolean)[] = [
    () => {
      markStage("decor-start");
      building ??= furnishSteps();
      const until = performance.now() + 90;
      for (;;) {
        const s = building.next();
        if (s.done) {
          home = s.value;
          return true;
        }
        loaded(s.value * 80);
        if (performance.now() > until && !INSPECT_MODE) return false;
      }
    },
    () => {
      world = new World(home!);
      loaded(82);
      return true;
    },
    () => {
      tuan = new PersonActor("tuan", world!);
      loaded(88);
      return true;
    },
    () => {
      shu = new PersonActor("shu", world!);
      loaded(94);
      return true;
    },
    () => {
      actors = new Actors(home!, world!, tuan!, shu!, new CatActor(world!));
      actors.connect(shell, camera.position);
      robot = new Robot(actors.world, home!.items["vacuum-dock"], home!.items["vacuum"]);
      bodies.push(actors.tuan.body, actors.shu.body);
      return true;
    },
    () => {
      state = createHomeState(home!);
      freezeStill(home!.group);
      homeClearing = new Clearing([
        ...homeBlocks(home!), ...shell.tall.map((q): Block => ({ id: q.id, room: null, x: q.x, z: q.z, ry: 0, hx: q.r, hz: q.r, top: q.h })),
      ]);
      lamps = new HomeLamps(home!);
      for (const o of [home!.group, actors!.tuan.char.root, actors!.shu.char.root, actors!.cat.char.root]) lamps.night.light(o);
      for (const o of shell.group.children) if (o.name !== "garden") lamps.night.light(o);
      homeGroup.add(lamps.night.group);
      for (const root of [homeGroup, actors!.tuan.char.root, actors!.shu.char.root]) {
        root.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) atHome.add(m as THREE.Material); });
      }
      stays(shell.group);
      melts(home!.group);
      for (const c of [actors!.tuan.char, actors!.shu.char, actors!.cat.char]) stays(c.root);
      homeGroup.add(home!.group);
      shell.hangAll(home!.onWall);
      shell.standAll(home!.wallBase);
      shell.setObstacles(home!.obstacles);
      homeGroup.add(actors!.cat.char.root);
      world3.add(actors!.tuan.char.root, actors!.shu.char.root, actors!.fan.char.root, actors!.baby, actors!.vehicle, actors!.yuesao, actors!.stroller);
      stays(actors!.fan.char.root);
      stays(actors!.baby);
      stays(actors!.vehicle);
      visitors[0] = actors!.tuan.pos;
      visitors[1] = actors!.shu.pos;
      movers.push(actors!.tuan.pos, actors!.shu.pos, actors!.cat.pos, robot!.pos, visitor);
      wear();
      robot!.set(props().vacuum);
      robot!.settle();
      actors!.setScene(props().scene);
      waitingScene = null;
      actors!.snapAll();
      showArea(wantedArea());
      for (const c of actors!.people) c.char.nameTag.visible = false;
      actors!.cat.char.nameTag.visible = false;
      if (rig.focus === "follow") openOn();
      settledAt = controlled()?.goal?.key ?? "";
      snapCamera = true;
      return true;
    },
    () => {
      // shaders for everything, hidden things included, so the first use of a thing does not stall
      if (place && !place.prepare() && !INSPECT_MODE) return false;
      warmUp(stage.renderer, world3, camera);
      ready = true;
      markStage("decor-complete");
      return true;
    },
    () => {
      // the first full picture was drawn behind the veil: now it can be seen and used
      lift();
      shown = true;
      markStage("first-frame");
      markSettled("home-visible");
      quietFrom = performance.now() + 900;
      return true;
    },
    () => {
      // the plants and the pond outside, one kind at a time
      if (performance.now() < quietFrom) return false;
      quietFrom = performance.now() + 60;
      if (!shell.grow.next().done) return false;
      shell.extras.visible = false;
      void stage.renderer.compileAsync(shell.extras, camera, world3).then(() => { shell.extras.visible = true; }, () => { shell.extras.visible = true; });
      stage.ready();
      (window as unknown as { __READY__?: boolean }).__READY__ = true;
      document.documentElement.dataset.ready = "true";
      logPerfSummary("home-ready");
      quietFrom = performance.now() + 5000;
      return true;
    },
    () => {
      /* Every set of clothes takes a moment to sew. That is done ahead, but only while nothing moves that anyone would
         see stop: nobody walks, no finger is near, the view rests. */
      const now = performance.now();
      if (now < quietFrom || rig.restedFor(now) < 2500 || actors!.people.some((p) => p.phase !== "there")) return false;
      quietFrom = now + 4000;
      return !actors!.prepareClothes(clothes++, props().outfits);
    },
    () => {
      for (const p of actors!.people) {
        p.char.setEffects({ towel: true });
        p.char.setEffects({ towel: false });
      }
      return true;
    },
  ];

  /* ---- the loop: rests while the page is hidden or the view is off screen ---- */
  let raf = 0;
  let lastAt = 0;
  let restedAt = 0;
  let onScreen = true;
  let held = false;
  let frames = 0;
  /** How long each loading step took, for the check tools. */
  const stepMs: number[] = [];
  const frame = (nowMs: number): void => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.3, Math.max(0, (nowMs - lastAt) / 1000));
    if (dt < 0.011 && frames > 0) return; // 120 Hz screens: every second picture is enough
    lastAt = nowMs;
    frames++;
    // the first frame has been seen: build on
    if (steps.length) {
      const from = performance.now();
      try {
        if (steps[0]!()) steps.shift();
      } catch (cause) {
        console.error(cause);
        if (ready) steps.shift(); // the last ones only save time later
        else {
          steps.length = 0;
          veil.textContent = "3D 畫面沒有載入完成，下面的按鈕都還能用。";
        }
      }
      if (stepMs.length < 200) stepMs.push(Math.round(performance.now() - from));
    }
    if (!ready) return; // no pictures behind the veil: all the time goes into building
    move(dt);
    draw(dt, nowMs);
    if (veiled !== "no" || steps.length > 2) return; // the last two steps are the clothes, which take their time
    const next = prepareAhead(inset > 0); // a place they will probably go to
    if (next) {
      clearingOf(next); // marks what can be cut off, before anything is compiled
      actors?.placeBuilt(next.id);
      warmUp(stage.renderer, next.group, camera, world3);
    }
  };
  const run = (): void => {
    const want = onScreen && !document.hidden && !INSPECT_MODE && !held;
    if (want && !raf) {
      const now = performance.now();
      // away for a while: everyone is simply where they belong by now
      if (restedAt && now - restedAt > 4000 && actors) {
        actors.snapAll(state?.roundSofaAngle() ?? 0);
        snapCamera = true;
      }
      lastAt = now;
      raf = requestAnimationFrame(frame);
    } else if (!want && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      restedAt = performance.now();
    }
  };
  /** Still-frame mode: one picture for every change. */
  let redrawQueued = false;
  const redraw = (): void => {
    if (redrawQueued) return;
    redrawQueued = true;
    queueMicrotask(() => {
      redrawQueued = false;
      actors?.travel();
      actors?.snapAll();
      robot?.settle();
      move(1.5); // lamps, doors and screens get to where they belong
      showArea(wantedArea());
      snapCamera = true;
      draw(0.016, performance.now());
      markInspectReady(`canvas=${canvas.width}x${canvas.height}`);
    });
  };

  const sized = new ResizeObserver(() => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    if (w === width && h === height) return;
    width = w;
    height = h;
    stage.resize(w, h);
    rig.refreshViewport();
    limitZoom();
    if (rig.mode === "whole" || rig.mode === "preset") applyFocus(rig.focus, true);
    if (INSPECT_MODE) redraw();
  });
  sized.observe(host);
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
    run();
  });
  seen.observe(host);
  document.addEventListener("visibilitychange", run);

  /* ---- for tests ---- */
  const describe = (p: PersonActor) => ({
    x: +p.pos.x.toFixed(3), y: +p.pos.y.toFixed(3), z: +p.pos.z.toFixed(3), area: p.area, phase: p.phase, busy: p.char.busy,
    pose: p.char.pose, action: p.char.action, seated: p.seated, spot: p.at?.key ?? null, goal: p.goal?.key ?? null,
    speed: +p.mover.speed.toFixed(2), left: +p.mover.left.toFixed(2), arrived: p.arrived, heading: +p.char.root.rotation.y.toFixed(2),
  });
  (window as unknown as { __HOME_DEBUG__?: unknown }).__HOME_DEBUG__ = {
    get ready() { return ready && veiled === "no" && shown; },
    get veil() { return veiled; },
    get loading() { return stepMs; },
    get area() { return area; },
    get frames() { return frames; },
    people: () => actors && { tuan: describe(actors.tuan), shu: describe(actors.shu) },
    cat: () => actors && { x: +actors.cat.pos.x.toFixed(3), y: +actors.cat.pos.y.toFixed(3), z: +actors.cat.pos.z.toFixed(3), phase: actors.cat.phase, pose: actors.cat.char.pose, action: actors.cat.char.action },
    vacuum: () => robot && { ...robot.pose },
    near: () => nearItem?.id ?? null,
    gone: () => clearing?.gone() ?? [],
    blocks: () => clearing?.list() ?? [],
    /** Turns the camera, for pictures. */
    look: (yaw: number, pitch?: number, dist?: number) => rig.point(yaw, pitch, dist),
    /** The same as a finger on that piece. */
    tap: (id: string) => useItem(id),
    /** What a tap at these page px would give, without doing it. In the whole view a tap only zooms. */
    target: (x: number, y: number) => {
      const box = canvas.getBoundingClientRect();
      return rig.isWhole ? null : targetAt(x - box.left, y - box.top);
    },
    /** Listens to taps as if the interface had given onTarget; null gives them back to it. */
    onTarget: (fn: House3DProps["onTarget"] | null) => { probe = fn; },
    /** Where a target is, px from the corner of the view. */
    where: (t: TapTarget) => view.project(t),
    items: () => Object.keys(home?.items ?? {}),
    spots: () => Object.keys(home?.spots ?? {}),
    item: (id: string) => { const it = home?.items[id]; return it ? [it.x, it.y, it.z, it.ry] : null; },
    taps: () => (place?.taps ?? []).map((q) => ({ label: q.label, at: q.box.getCenter(new THREE.Vector3()).toArray() })),
    path: (who: Who) => actors?.[who].mover.path,
    blocked: (x: number, z: number, r?: number) => actors?.world.area(area).nav.blocked(x, z, r),
    /** Sends someone to a named spot or a floor point until the next change of the scene. */
    go: (who: Who, to: SpotId | Point) => actors?.order(who, to),
    /** Puts the two (and what is on) into any scene; null gives the scene back to the interface. */
    scene: (patch: Partial<Scene3D> | null) => {
      const was = latest.current;
      forced = null;
      const p = { ...was, scene: patch ? { ...was.scene, walk: undefined, ...patch } : was.scene };
      view.set(p, was);
      latest.current = p;
      forced = patch ? p.scene : null;
    },
    /** Stops the pictures, for a screenshot; people stay as they are. */
    hold: (on: boolean) => { held = on; restedAt = 0; run(); restedAt = 0; },
    /** The view as it opens on the person in focus. */
    open: (view: PlaceView | null = null) => { tried = view; openOn(); tried = null; },
    /** Everybody in the place on screen, at once. */
    crowd: () => { while (place && !place.prepare()); },
    /** One picture now, with the camera where it is heading. */
    draw: () => { snapCamera = true; publishedAt = -Infinity; draw(0.016, performance.now()); },
    /** One frame of this length, as while playing. */
    tick: (sec: number) => draw(sec, performance.now()),
    /** Lets time pass without drawing. */
    skip: (sec: number) => { for (let s = 0; s < sec; s += 0.05) { move(0.05); place?.update(0.05, t, props().night); } },
    /** Where a world point is on screen, CSS px. */
    project: (x: number, y: number, z: number) => {
      const q = new THREE.Vector3(x, y, z).project(camera);
      const box = canvas.getBoundingClientRect();
      return [box.left + ((q.x + 1) / 2) * box.width, box.top + ((1 - q.y) / 2) * box.height];
    },
    three: { scene: world3, camera, renderer: stage.renderer },
    heads: () => actors!.people.map((p) => p.char.headTop(new THREE.Vector3()).toArray().map((n) => +n.toFixed(2))),
  };

  /* ---- go ---- */
  stage.setNight(props().night, true);
  limitZoom();
  if (props().focus !== "follow") applyFocus(props().focus, true);
  markStage("skeleton-built");
  if (INSPECT_MODE) {
    for (const step of steps) if (!ready) step();
    steps.length = 0;
    while (!shell.grow.next().done);
    lift();
    veil.style.transition = "none";
    applyFocus(props().focus, true);
    redraw();
    queueMicrotask(() => {
      markStage("first-frame");
      markSettled("inspect-first-frame");
    });
  } else {
    run(); // nothing to draw yet: the loading text covers the view, all the time goes into building
  }

  const view: HomeView = {
    set(p, was) {
      if (forced) {
        latest.current = p = { ...p, scene: forced };
        was = { ...was, scene: forced };
      }
      if (p.scene !== was.scene) {
        // a place that is not on screen yet is only put together behind the veil
        if (ready && !reduced && wantsVeil()) waitingScene = p.scene;
        else if (actors) actors.setScene(p.scene);
        if (waitingScene) waitingScene = p.scene;
      }
      if (p.night !== was.night) stage.setNight(p.night);
      if (p.vacuum !== was.vacuum) robot?.set(p.vacuum);
      if (p.outfits !== was.outfits || p.fitness !== was.fitness || p.looks !== was.looks) wear();
      if ((p.bottomInset ?? 0) !== inset) {
        inset = p.bottomInset ?? 0;
        rig.setBottomInset(inset);
        if (rig.asFramed) applyFocus(rig.focus); // the whole house still fits above the panel
      }
      if (p.followNonce !== was.followNonce) applyFocus("follow");
      else if (p.focus !== was.focus && p.focus !== rig.focus) applyFocus(p.focus);
      if (INSPECT_MODE) redraw();
    },
    rotate: (deg) => {
      rig.turnBy(deg);
      if (INSPECT_MODE) redraw();
    },
    vacuum: () => robot?.pose ?? null,
    project: (t) => (veiled === "no" && ready ? taps.project(t) : null),
    zoom: (factor) => {
      rig.setZoom(rig.zoom * factor);
      if (INSPECT_MODE) redraw();
    },
    tapNear: () => { if (nearItem) useItem(nearItem.id); },
    dispose() {
      cancelAnimationFrame(raf);
      detach();
      sized.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", run);
      actors?.dispose();
      labels.dispose();
      delete (window as unknown as { __HOME_CAMERA__?: unknown }).__HOME_CAMERA__;
      delete (window as unknown as { __HOME_DEBUG__?: unknown }).__HOME_DEBUG__;
      delete document.documentElement.dataset.camera;
      stage.dispose();
      canvas.remove();
    },
  };
  return view;
}

/** Kitchen and hall are one open space. */
const sameSpace = (a: RoomId | null, b: RoomId | null): boolean => a === b || (a === "hall" && b === "kitchen") || (a === "kitchen" && b === "hall");

/** The furniture as boxes. What hangs on a wall goes with its wall, what is carried around is small. */
/** Beds and desks are low but for one part. */
const BODY: Record<string, number> = { bed: 0.62, "guest-bed": 0.6, desk: 0.76, "coffee-table": 0.46 };
function homeBlocks(home: HomeBuild): Block[] {
  const out: Block[] = [];
  const rugs = Object.values(home.items).filter((it) => it.y < 0.05 && it.bounds.max.y < 0.06 && it.bounds.max.x > 0.7);
  for (const it of Object.values(home.items)) {
    const b = it.bounds;
    if (b.isEmpty() || it.y + b.max.y < 0.08 || it.piece.parent?.name.includes("@") || it.piece.position.x !== it.x && Math.abs(it.piece.position.x - it.x) > 0.01) continue;
    const block = blockOf(it.id, it.room, it.x, it.z, it.ry, b, it.y + b.max.y);
    block.body = BODY[it.id];
    const reach = Math.hypot(block.hx, block.hz);
    block.onRug = rugs.some((r) => {
      const turned = Math.abs(Math.sin(r.ry)) > 0.7;
      const [hx, hz] = turned ? [r.bounds.max.z, r.bounds.max.x] : [r.bounds.max.x, r.bounds.max.z];
      const k = r.piece.scale.x;
      return Math.abs(r.x - block.x) < hx * k + reach && Math.abs(r.z - block.z) < hz * k + reach;
    });
    out.push(block);
  }
  return out;
}
/** The piece a tap box of a place stands for: the one that fills most of it. None for a zone with several things in it. */
function under(box: THREE.Box3, blocks: readonly Block[]): Block | null {
  const w = box.max.x - box.min.x;
  const d = box.max.z - box.min.z;
  let best: Block | null = null;
  let most = 0.4;
  for (const b of blocks) {
    const c = Math.abs(Math.cos(b.ry));
    const s = Math.abs(Math.sin(b.ry));
    const hx = b.hx * c + b.hz * s;
    const hz = b.hx * s + b.hz * c;
    const over = Math.min(box.max.x, b.x + hx) - Math.max(box.min.x, b.x - hx);
    const deep = Math.min(box.max.z, b.z + hz) - Math.max(box.min.z, b.z - hz);
    if (over <= 0 || deep <= 0 || box.min.y > b.top) continue;
    const share = (over * deep) / Math.max(w * d, 4 * hx * hz);
    if (share > most) { most = share; best = b; }
  }
  return best;
}
/** The same for a place outside, where the pieces only tell their footprint. */
function placeBlocks(group: THREE.Group): Block[] {
  const out: Block[] = [];
  /** Some kinds stand there several times; every one gets a name of its own. */
  const names = new Map<string, number>();
  const nameOf = (o: THREE.Object3D): string => {
    const n = (names.get(o.name) ?? 0) + 1;
    names.set(o.name, n);
    return n > 1 ? `${o.name}#${n}` : o.name;
  };
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const b = new THREE.Box3();
  group.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D): void => {
    const info = (o.userData as { piece?: { footprint: readonly number[]; height: number; mount?: string; crown?: readonly [number, number] } }).piece;
    if (info) {
      if (!info.footprint[0] || info.height < 0.55 || (info.mount ?? "floor") !== "floor") return;
      o.matrixWorld.decompose(at, q, size);
      const [w, d] = info.crown ? [info.crown[0], info.crown[0]] : (info.footprint as [number, number]);
      const reach = o.userData.reach as THREE.Box3 | undefined;
      const over = Math.max(w, d) > 1.9 ? 0.2 : 0.12;
      b.min.set(-w / 2 - over, 0, -d / 2 - over);
      b.max.set(w / 2 + over, info.height, d / 2 + over);
      if (reach && !info.crown) b.union(reach); // some parts are already joined with their neighbours, so neither is enough alone
      out.push({ ...blockOf(nameOf(o), null, at.x, at.z, e.setFromQuaternion(q, "YXZ").y, b, at.y + info.height), onFloor: true, above: info.crown?.[1] });
      return;
    }
    for (const c of o.children) walk(c);
  };
  walk(group);
  return out;
}
function blockOf(id: string, room: RoomId | null, x: number, z: number, ry: number, b: THREE.Box3, top: number): Block {
  const cx = (b.min.x + b.max.x) / 2;
  const cz = (b.min.z + b.max.z) / 2;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return { id, room, x: x + cx * c + cz * s, z: z + cz * c - cx * s, ry, hx: (b.max.x - b.min.x) / 2, hz: (b.max.z - b.min.z) / 2, top };
}

/** The names the sale list uses. */
const SALE_NAME: Record<string, string> = { "sale-chair": "Sihoo M57 椅子" };

/** Merged, nameless meshes never move by themselves, so three need not work out their place every frame. */
function freezeStill(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D) => {
    if (o.name.startsWith("mv-")) return;
    if (o instanceof THREE.Mesh && o.name === "" && o.children.length === 0) o.matrixAutoUpdate = false;
    for (const c of o.children) walk(c);
  };
  walk(root);
}

/** Compiles every material before it is needed. Meshes that were merged away keep their material but have nothing to
    draw; a shared material compiled for one of those would come out without its vertex colours. */
function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, lights?: THREE.Scene): void {
  const empty: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  scene.traverse((o) => { if (o instanceof THREE.Mesh && o.layers.mask === 0) empty.push([o, o.material]); });
  for (const [o] of empty) o.material = [];
  renderer.compile(scene, camera, lights);
  for (const [o, m] of empty) o.material = m;
}

export function House3D(props: House3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const nearRef = useRef<HTMLButtonElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const viewRef = useRef<HomeView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !veilRef.current || !nearRef.current || !layerRef.current) return;
    try {
      viewRef.current = openHomeView(host, veilRef.current, nearRef.current, layerRef.current, latest);
    } catch (cause) {
      console.error(cause);
      setError("這個裝置暫時開不了 3D 畫面，下面的按鈕都還能用。");
      if (INSPECT_MODE) markInspectReady("canvas=unavailable");
      return;
    }
    return () => {
      viewRef.current?.dispose();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const was = latest.current;
    latest.current = props;
    if (was !== props) viewRef.current?.set(props, was);
  });

  const controls = props.viewRef;
  useEffect(() => {
    if (!controls) return;
    controls.current = { rotate: (deg) => viewRef.current?.rotate(deg), zoom: (f) => viewRef.current?.zoom(f), vacuum: () => viewRef.current?.vacuum() ?? null,
      project: (t) => viewRef.current?.project(t) ?? null };
    return () => { controls.current = null; };
  }, [controls]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={hostRef}
        className="h-full w-full"
        role="img"
        aria-label="小團和小鼠的家：點人物跟著看，點地板走過去，單指轉動，雙指縮放"
      />
      <div ref={layerRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      <div
        ref={veilRef}
        role="status"
        className="pointer-events-none absolute inset-0 flex items-center justify-center text-[14px] font-semibold"
        style={{ background: "#f6ead6", color: "#766b5c" }}
      >
        小團和小鼠的小家載入中…
      </div>
      <button
        ref={nearRef}
        type="button"
        tabIndex={-1}
        onClick={() => viewRef.current?.tapNear()}
        className="absolute top-0 left-0 flex h-11 items-center px-1 whitespace-nowrap"
        style={{ display: "none", opacity: 0, pointerEvents: "none", transition: "opacity 180ms" }}
      >
        {/* small to look at, large enough for a finger */}
        <span
          className="block rounded-full text-[12px] font-semibold"
          style={{
            height: 26, lineHeight: "26px", padding: "0 11px", color: "#fffdf8", background: "rgb(74 107 80 / 0.94)",
            boxShadow: "0 1px 5px rgb(67 59 49 / 0.25)",
          }}
        />
      </button>
      {error ? <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm font-semibold">{error}</p> : null}
    </div>
  );
}
