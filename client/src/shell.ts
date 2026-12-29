import * as THREE from "three";
import { buildCurtains, buildFrontDoor, buildGlassWall, buildInnerDoor, buildWindow, windowOpening } from "./parts/doors-windows";
import { C } from "./parts/shared/kit";
import type { ColorName } from "./parts/shared/kit";
import { HOME, HOME_ROOMS, roomAt, WALL_T, wallRects, WALLS, WINDOWS } from "./plan";
import type { Opening, Rect, RoomId, WallLine, WindowPlan } from "./plan";
import { buildFloors } from "./shellFloors";
import { buildGarden, type TallPlant } from "./shellGarden";
import { bakePiece, Parts, quarter, softBox, Soup } from "./shellMesh";
import { contactPatches } from "./stage";

/* ------------------------------------------------------------------ */
/* The house itself: floors, walls, glass, doors, railing, garden.     */
/* Every measurement comes from plan.ts.                               */
/*                                                                     */
/* Walls are cut into one stretch per room. A stretch that stands      */
/* between the camera and what it looks at sinks into the floor until  */
/* only a low edge is left, together with its windows and doors.       */
/* ------------------------------------------------------------------ */

export type ViewMode = "follow" | "free" | "whole" | "preset";
export interface ShellInput {
  camera: THREE.Vector3;
  target: THREE.Vector3;
  /** "whole": looking at the entire house. */
  mode: ViewMode;
  /** Floor positions of the people, the cat and the vacuum. */
  movers: readonly THREE.Vector3[];
  night: boolean;
  /** The view has jumped: walls are simply where they belong. */
  snap?: boolean;
}
export interface ShellBuild {
  group: THREE.Group;
  /** Plants and the pond in the garden, and which of them are tall. */
  extras: THREE.Group;
  /** Makes the extras, a little with every call. */
  grow: Generator<void, void>;
  tall: TallPlant[];
  /** Every frame: doors open for whoever is near, walls between the camera and the target drop low. */
  update(dt: number, t: number, input: ShellInput): void;
  /** Objects to raycast for taps; userData.door or userData.window holds the opening id, userData.label its name. */
  tapTargets: THREE.Object3D[];
  /** Floor to raycast for walking. */
  floors: THREE.Object3D[];
  /** Something hanging on a wall (a picture, a mirror, wall cabinets): it sinks and disappears together with that wall. */
  hang(obj: THREE.Object3D, x: number, z: number): void;
  /** The same for everything furnish hangs up: per wall id, one child group per room, named "room@wall". */
  hangAll(onWall: Record<string, THREE.Object3D>): void;
  /** Panels and tiles on the lower part of the walls: they stay while their stretch of wall is at least 1.0 high, and sink
      with it below that. userData.at = [x, z] of the stretch. */
  standAll(wallBase: readonly THREE.Object3D[]): void;
  /** Furniture footprints, so that a door never swings into one when it can also open the other way. */
  setObstacles(rects: readonly Rect[]): void;
  /** The current height of every stretch of wall (for checks, or to hide something with a wall). */
  panels(): { id: string; line: string; from: number; to: number; rooms: (RoomId | null)[]; h: number; goal: number }[];
  /** The room looked into. It only changes once the view is clearly inside the next one. */
  focusRoom(): RoomId | null;
  /** The entire house is on screen. */
  wholeView(): boolean;
  /** Opens or shuts a door or window by hand (ids of OPENINGS). A door shuts again by itself some time after everybody has left it. */
  setOpen(id: string, on: boolean): void;
  isOpen(id: string): boolean;
  /** Somebody (their position, the same vector as in `movers`) is on the way to this one to open or shut it by hand: it waits for the hand. */
  aim(who: THREE.Vector3, id: string | null): void;
  /** For checks: every door leaf as a floor line, how far it is open, and whether it stands up. */
  leaves(): { door: string; open: number; line: Rect }[];
}

const FULL = 2.2;
const LOW = 0.35;
const HALF = 1;
const DOOR_H = 1.85;
const T = WALL_T / 2;

/** Quiet wall colours, one per room; the outside of the house is cream. */
const TINT: Record<RoomId, string> = {
  master: "#dddecd", wardrobe: "#f4dad1", masterBath: "#e6e4d4", livingRoom: "#f9ebd1", kitchen: "#eef0e0",
  hall: "#dcddcc", leisure: "#dbe2e0", guest: "#f4dcd3", guestBath: "#e6e4d4", balcony: "#fbf5ea",
};
const OUTSIDE = "#fbf4e8";
const CAP = "#fffaf1";
const SKIRT = "#fffaf2";

/** From a wall's own directions (u along it, v across, towards +z / -x) to the world. */
const wallFrame = (axis: "x" | "z", u: number, at: number): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationY(axis === "x" ? 0 : -Math.PI / 2).setPosition(axis === "x" ? u : at, 0, axis === "x" ? at : u);

interface Panel {
  id: string;
  line: WallLine;
  from: number;
  to: number;
  /** Room on the low side (smaller z / x) and on the high side. */
  rooms: [RoomId | null, RoomId | null];
  part: number;
  doorPart: number;
  h: number;
  goal: number;
  /** Seconds the current decision has held. */
  held: number;
}
interface Hung { obj: THREE.Object3D; y: number; panels: Panel[] }
interface Leaf {
  part: number;
  width: number;
  /** Sliding: how far along u when open. Hinged: 0. */
  slide: number;
  /** Hinged: direction from the hinge to the lock along u (+1 / -1). Sliding: 0. */
  dir: number;
}
interface Door {
  op: Opening;
  panel: Panel;
  leaves: Leaf[];
  open: number;
  wantOpen: boolean;
  /** Hinged: which side the leaf swings to (+1: towards +v). */
  side: 1 | -1;
  angle: number;
  /** Opened by hand: stays open until it is shut, or nobody has been near for a while (seconds). */
  held: number;
  /** Shut by hand: stays shut although somebody stands in front of it. */
  shut: boolean;
  /** In a wall that has gone down the leaf stands up again for whoever puts a hand on it, 0..1. */
  up: number;
}
/** A window with two leaves that turn outwards; the curtain in front of it moves in the wind. */
interface Casement {
  plan: WindowPlan;
  panel: Panel;
  leaves: { part: number; turn: number }[];
  curtains: { part: number; turn: number }[];
  want: boolean;
  open: number;
}
/** Seconds a door opened by hand stays open with nobody near. */
const HELD = 25;

/* ---------------- walls ---------------- */

const R_END = 0.045;
/** Marks the cut faces between two stretches: they would draw thin shadow lines on the wall. */
const NO_SHADOW = -1;
/** One stretch of plain wall between y0 and y1, u0..u1, with window holes. */
function wallBlock(
  s: Soup, m: THREE.Matrix4, part: number, u0: number, u1: number, y0: number, y1: number,
  colours: { plus: string; minus: string }, round: [boolean, boolean], holes: { u: number; pts: THREE.Vector2[] }[] = [],
): void {
  const a = u0 + (round[0] ? R_END : 0);
  const b = u1 - (round[1] ? R_END : 0);
  const f = { rough: 0.92 };
  for (const side of [1, -1] as const) {
    const colour = side > 0 ? colours.plus : colours.minus;
    if (!holes.length) {
      const pts: [number, number, number][] = [[a, y0, side * T], [b, y0, side * T], [b, y1, side * T], [a, y1, side * T]];
      s.poly(m, part, side > 0 ? pts : pts.reverse(), [0, 0, side], colour, f);
    } else {
      const outer = [new THREE.Vector2(a, y0), new THREE.Vector2(b, y0), new THREE.Vector2(b, y1), new THREE.Vector2(a, y1)];
      const g = new THREE.ShapeGeometry(Object.assign(new THREE.Shape(outer), {
        holes: holes.map((h) => new THREE.Path(h.pts.map((p) => new THREE.Vector2(p.x + h.u, p.y)))),
      }));
      const flip = side > 0 ? new THREE.Matrix4().makeTranslation(0, 0, T) : new THREE.Matrix4().makeScale(1, 1, -1).setPosition(0, 0, -T);
      s.mesh(g, new THREE.Matrix4().multiplyMatrices(m, flip), part, colour, f);
    }
  }
  for (const end of [0, 1] as const) {
    const u = end ? u1 : u0;
    const d = end ? 1 : -1;
    /* Plan of the end, from the +v face round to the -v face. */
    const q = quarter(3);
    const plan: { u: number; v: number; nu: number; nv: number }[] = round[end]
      ? [
        ...q.map(([sn, cs]) => ({ u: u - d * R_END + d * R_END * sn, v: T - R_END + R_END * cs, nu: d * sn, nv: cs })),
        ...q.map(([sn, cs]) => ({ u: u - d * R_END + d * R_END * cs, v: -(T - R_END) - R_END * sn, nu: d * cs, nv: -sn })),
      ]
      : [{ u, v: T, nu: d, nv: 0 }, { u, v: -T, nu: d, nv: 0 }];
    const face = round[end] ? f : { ...f, metal: NO_SHADOW };
    for (let i = 0; i < plan.length - 1; i++) {
      const p = plan[i]!;
      const n = plan[i + 1]!;
      const c = (p.v + n.v) / 2 > 0 ? colours.plus : colours.minus;
      const pts: [number, number, number][] = [[p.u, y0, p.v], [n.u, y0, n.v], [n.u, y1, n.v], [p.u, y1, p.v]];
      s.poly(m, part, d > 0 ? pts : pts.reverse(), [(p.nu + n.nu) / 2, 0, (p.nv + n.nv) / 2], c, face);
    }
  }
  if (y0 > 0) s.poly(m, part, [[u0, y0, -T], [u1, y0, -T], [u1, y0, T], [u0, y0, T]], [0, -1, 0], CAP, f);
}

/** Soft rounded edge along the top of a wall. */
function capStrip(s: Soup, m: THREE.Matrix4, part: number, u0: number, u1: number, top: number): void {
  const over = 0.022;
  const h = 0.07;
  const r = 0.03;
  const w = T + over;
  const q = quarter(3);
  /* Section (v, y) going over the top from +v to -v. */
  const sec: { v: number; y: number; nv: number; ny: number }[] = [
    { v: T - 0.004, y: top - h, nv: 0.3, ny: -0.95 },
    { v: w, y: top - h + 0.014, nv: 1, ny: -0.2 },
    ...q.slice().reverse().map(([sn, cs]) => ({ v: w - r + r * sn, y: top - r + r * cs, nv: sn, ny: cs })),
  ];
  const all = [...sec, ...sec.slice().reverse().map((p) => ({ ...p, v: -p.v, nv: -p.nv }))];
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (const u of [u0, u1]) for (const p of all) { pos.push(u, p.y, p.v); nor.push(0, p.ny, p.nv); }
  const n = all.length;
  for (let i = 0; i < n - 1; i++) idx.push(i, n + i, n + i + 1, i, n + i + 1, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  s.mesh(g, m, part, CAP, { rough: 0.6 });
  for (const [u, d] of [[u0, -1], [u1, 1]] as const) {
    const pts = all.map((p): [number, number, number] => [u, p.y, p.v]);
    s.poly(m, part, d > 0 ? pts : pts.reverse(), [d, 0, 0], CAP, { rough: 0.6, metal: NO_SHADOW });
  }
}

function skirting(s: Soup, m: THREE.Matrix4, part: number, u0: number, u1: number, side: 1 | -1): void {
  const h = 0.1;
  const d = 0.022;
  const flip = (pts: [number, number, number][]) => (side > 0 ? pts : pts.reverse());
  const v0 = side * T;
  const v1 = side * (T + d);
  const f = { rough: 0.6 };
  s.poly(m, part, flip([[u0, 0, v1], [u1, 0, v1], [u1, h - 0.014, v1], [u0, h - 0.014, v1]]), [0, 0, side], SKIRT, f);
  s.poly(m, part, flip([[u0, h - 0.014, v1], [u1, h - 0.014, v1], [u1, h, v0], [u0, h, v0]]), [0, 0.8, side * 0.5], SKIRT, f);
}

/* ---------------- own frames and sliding leaves ---------------- */

const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0) =>
  new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));

/** Soft casing around an opening, on both faces of the wall; w = width of the opening. */
function casing(s: Soup, m: THREE.Matrix4, part: number, w: number, colour: ColorName): void {
  const f = { rough: 0.55 };
  const deep = WALL_T + 0.07;
  const bar = 0.085;
  for (const side of [-1, 1]) s.mesh(softBox(bar, DOOR_H + 0.05, deep, 0.026), at(m, side * (w / 2 + 0.006), (DOOR_H + 0.05) / 2, 0), part, C[colour], f);
  s.mesh(softBox(w + bar + 0.012, bar, deep, 0.026), at(m, 0, DOOR_H + 0.01, 0), part, C[colour], f);
}

/** Glazed sliding leaf standing on the floor, middle of its width at u = 0. */
function glassLeaf(
  s: Soup, g: Soup, m: THREE.Matrix4, part: number, w: number,
  o: { colour: ColorName; cols: number; rows: number; frosted?: boolean; pull: number },
): void {
  const h = DOOR_H - 0.03;
  const st = 0.07;
  const d = 0.046;
  const f = { rough: 0.5 };
  const wood = C[o.colour];
  for (const q of [-1, 1]) {
    s.mesh(softBox(st, h, d, 0.016), at(m, q * (w / 2 - st / 2), h / 2 + 0.012, 0), part, wood, f);
  }
  s.mesh(softBox(w - 0.02, st, d - 0.002, 0.016), at(m, 0, h - st / 2 + 0.012, 0), part, wood, f);
  s.mesh(softBox(w - 0.02, 0.15, d - 0.002, 0.016), at(m, 0, 0.087, 0), part, wood, f);
  const y0 = 0.155;
  const y1 = h - st + 0.02;
  for (let i = 1; i < o.cols; i++) s.mesh(softBox(0.026, y1 - y0, 0.028, 0.01), at(m, -w / 2 + (w * i) / o.cols, (y0 + y1) / 2, 0), part, wood, f);
  for (let i = 1; i < o.rows; i++) s.mesh(softBox(w - st, 0.026, 0.028, 0.01), at(m, 0, y0 + ((y1 - y0) * i) / o.rows, 0), part, wood, f);
  const pane: [number, number, number][] = [[-w / 2 + st, y0, 0], [w / 2 - st, y0, 0], [w / 2 - st, y1, 0], [-w / 2 + st, y1, 0]];
  g.poly(m, part, pane, [0, 0, 1], o.frosted ? "#f1f7f6" : C.glass, { rough: o.frosted ? 0.7 : 0.08, alpha: o.frosted ? 0.82 : 0.2 });
  for (const q of [-1, 1]) s.mesh(softBox(0.026, 0.3, 0.03, 0.012), at(m, o.pull * (w / 2 - st / 2), 0.95, q * 0.03), part, C.brass, { rough: 0.32, metal: 0.75 });
}

/* ---------------- the build ---------------- */

export function buildShell(): ShellBuild {
  const group = new THREE.Group();
  group.name = "shell";
  const parts = new Parts();
  const solid = new Soup();
  const glass = new Soup();
  const panels: Panel[] = [];
  const doors: Door[] = [];
  const casements: Casement[] = [];
  const hung: Hung[] = [];
  const bases: { obj: THREE.Object3D; panel: Panel }[] = [];
  const tapTargets: THREE.Object3D[] = [];

  const addTap = (m: THREE.Matrix4, w: number, op: Opening) => {
    /* Not drawn, but still found by a raycast. */
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, DOOR_H + 0.1, 0.34), new THREE.MeshBasicMaterial({ visible: false }));
    box.applyMatrix4(at(m, 0, (DOOR_H + 0.1) / 2, 0));
    box.name = `tap-${op.id}`;
    box.userData = { door: op.id, ...(op.label ? { label: op.label } : {}) };
    group.add(box);
    tapTargets.push(box);
  };

  /* ---- cut every wall line where another one meets it ---- */
  for (const line of WALLS) {
    if (line.kind === "rail") continue;
    const cuts = new Set<number>([line.from, line.to]);
    for (const other of WALLS) {
      if (other.axis === line.axis || other.kind === "rail") continue;
      if (other.at > line.from + 0.01 && other.at < line.to - 0.01 && line.at >= other.from - 0.01 && line.at <= other.to + 0.01) cuts.add(other.at);
    }
    const stops = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i]!;
      const to = stops[i + 1]!;
      const mid = (from + to) / 2;
      const room = (d: number) => (line.axis === "x" ? roomAt(mid, line.at + d) : roomAt(line.at + d, mid));
      const panel: Panel = {
        id: `${line.id}:${i}`, line, from, to, rooms: [room(-0.2), room(0.2)],
        part: parts.add(), doorPart: parts.add(), h: FULL, goal: FULL, held: 9,
      };
      panels.push(panel);
      if (line.kind === "glass") buildGlass(panel, i === 0, i === stops.length - 2);
      else buildSolid(panel, i === 0, i === stops.length - 2);
    }
  }

  function openingsOf(p: Panel): Opening[] {
    return p.line.openings.filter((o) => o.from >= p.from - 0.01 && o.to <= p.to + 0.01).sort((a, b) => a.from - b.from);
  }
  /** Colours of the +v and -v faces: for a wall along z, +v points to -x. */
  function coloursOf(p: Panel): { plus: string; minus: string } {
    const c = (r: RoomId | null) => (r && r !== "balcony" ? TINT[r] : OUTSIDE);
    const [low, high] = p.rooms;
    return p.line.axis === "x" ? { plus: c(high), minus: c(low) } : { plus: c(low), minus: c(high) };
  }

  function buildSolid(p: Panel, first: boolean, last: boolean): void {
    const { line } = p;
    const m = wallFrame(line.axis, 0, line.at);
    const colours = coloursOf(p);
    const outer = line.outward !== undefined;
    /* Outer walls close the corners; inner walls end in the middle of the wall they meet. */
    const reach = outer ? T : 0;
    const u0 = p.from - (first ? reach : 0);
    const u1 = p.to + (last ? reach : 0);
    const ops = openingsOf(p);
    const windows = WINDOWS.filter((w) => w.wall === line.id && w.at > p.from && w.at < p.to);
    let from = u0;
    let open = false;
    for (const next of [...ops, null]) {
      const to = next ? next.from : u1;
      const inside = windows.filter((w) => w.at - w.w / 2 > from && w.at + w.w / 2 < to);
      wallBlock(solid, m, p.part, from, to, 0, FULL - 0.045, colours, [open, Boolean(next)],
        inside.map((w) => ({ u: w.at, pts: windowOpening({ w: w.w, h: w.h, y: w.y }) })));
      capStrip(solid, m, p.part, from, to, FULL);
      for (const side of [1, -1] as const) {
        const roomSide = (line.axis === "x" ? side > 0 : side < 0) ? p.rooms[1] : p.rooms[0];
        if (roomSide) skirting(solid, m, p.part, from, to, side);
      }
      for (const w of inside) addWindow(p, w);
      if (next) {
        /* Reaches over the rounded ends of the wall on both sides, so no groove shows above the door. */
        wallBlock(solid, m, p.doorPart, next.from - R_END, next.to + R_END, DOOR_H, FULL - 0.045, colours, [false, false]);
        capStrip(solid, m, p.doorPart, next.from, next.to, FULL);
        addDoor(p, next);
        from = next.to;
        open = true;
      }
    }
  }

  function addWindow(p: Panel, w: WindowPlan): void {
    const { line } = p;
    /* The piece's +z must look into the room. */
    const inward = -(line.outward ?? 1);
    const faceV = line.axis === "x" ? inward : -inward;
    const m = at(wallFrame(line.axis, w.at, line.at), 0, 0, 0, faceV > 0 ? 0 : Math.PI);
    const piece = buildWindow({ w: w.w, h: w.h, y: w.y, t: WALL_T, sill: w.curtain ? "none" : "plant", leaves: !w.fixed });
    const world = new THREE.Vector3();
    /** A part that turns round the upright line at x, z of the window's own space. */
    const pivot = (x: number, z: number) => { world.set(x, 0, z).applyMatrix4(m); return parts.add(world.x, 0, world.z); };
    const c: Casement = { plan: w, panel: p, leaves: [], curtains: [], want: false, open: 0 };
    bakePiece(piece, m, solid, glass, p.part, {
      partOf: (name) => {
        if (!name.startsWith("mv-win-")) return { part: p.part, m };
        const leaf = piece.getObjectByName(name)!, part = pivot(leaf.position.x, leaf.position.z);
        c.leaves.push({ part, turn: name.endsWith("left") ? 1 : -1 });
        return { part, m };
      },
    });
    if (w.curtain) {
      const cloth = buildCurtains({ w: w.w, h: w.h, y: w.y, t: WALL_T, color: w.curtain, long: false, out: 0.13 });
      const edge = w.w / 2 + 0.27, left = pivot(-edge, 0.21), right = pivot(edge, 0.21);
      c.curtains.push({ part: left, turn: -1 }, { part: right, turn: 1 });
      bakePiece(cloth, m, solid, glass, p.part, {
        oneSided: true, sides: { left, right }, // rail and rings stay with the wall
      });
    }
    if (w.fixed) return;
    casements.push(c);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w.w + 0.1, w.h + 0.1, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
    box.applyMatrix4(at(m, 0, w.y + w.h / 2, 0));
    box.name = `tap-window-${w.id}`;
    box.userData = { window: w.id, label: w.label };
    group.add(box);
    tapTargets.push(box);
  }

  function buildGlass(p: Panel, first: boolean, last: boolean): void {
    const { line } = p;
    const ops = openingsOf(p);
    let from = p.from - (first ? T : 0);
    for (const next of [...ops, null]) {
      const to = next ? next.from : p.to + (last ? T : 0);
      const m = wallFrame(line.axis, (from + to) / 2, line.at);
      bakePiece(buildGlassWall({ w: to - from, h: FULL, t: WALL_T, frame: "cream", bays: Math.max(1, Math.round((to - from) / 1.45)) }), m, solid, glass, p.part);
      if (!next) break;
      /* Head above the door: its own part, so nothing is left across the doorway when the wall is low. */
      const w = next.to - next.from;
      const head = wallFrame(line.axis, (next.from + next.to) / 2, line.at);
      const f = { rough: 0.55 };
      solid.mesh(softBox(w + 0.02, 0.075, WALL_T + 0.05, 0.026), at(head, 0, FULL - 0.0375, 0), p.doorPart, C.cream, f);
      solid.mesh(softBox(w + 0.02, 0.07, WALL_T + 0.012, 0.022), at(head, 0, DOOR_H + 0.035, 0), p.doorPart, C.cream, f);
      const [y0, y1] = [DOOR_H + 0.07, FULL - 0.075];
      glass.poly(head, p.doorPart, [[-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y1, 0], [-w / 2, y1, 0]], [0, 0, 1], C.glass, { rough: 0.12, alpha: 0.34, glow: 1 });
      addDoor(p, next);
      from = next.to;
    }
  }

  function addDoor(p: Panel, op: Opening): void {
    const { line } = p;
    const w = op.to - op.from;
    const m = wallFrame(line.axis, (op.from + op.to) / 2, line.at);
    const part = p.doorPart;
    const world = new THREE.Vector3();
    const door: Door = { op, panel: p, leaves: [], open: 0, wantOpen: false, side: 1, angle: 0, held: 0, shut: false, up: 0 };
    const leafPart = (u: number) => {
      world.set(u, 0, 0).applyMatrix4(m);
      return parts.add(world.x, 0, world.z);
    };
    /* Threshold: a slim oak strip hides where two floors meet. */
    if (line.kind !== "glass") solid.mesh(softBox(w, 0.024, WALL_T + 0.03, 0.01), at(m, 0, 0, 0), 0, "#d9bf9b", { rough: 0.6 });

    if (op.kind === "open") casing(solid, m, part, w, "cream");
    else if (op.kind === "hinged" || op.kind === "front") {
      /* Plan: `swing` +1 opens towards +z / +x. In the wall's own frame +v is +z, or -x. */
      door.side = ((op.swing ?? 1) * (line.axis === "x" ? 1 : -1)) as 1 | -1;
      const hinge = op.hinge === "to" ? "right" : "left";
      const front = op.kind === "front";
      const piece = front
        ? buildFrontDoor({ w, h: DOOR_H, t: WALL_T, hinge, swing: 1, step: false })
        : buildInnerDoor({ w, h: DOOR_H, t: WALL_T, hinge, swing: 1, color: "cream", frame: "oak" });
      const mv = piece.getObjectByName("mv-leaf")!;
      const box = new THREE.Box3().setFromObject(mv);
      /* The leaf hangs in the middle of the wall so that it can open to either side. */
      const shift = -(box.min.z + box.max.z) / 2;
      const id = leafPart(mv.position.x);
      door.leaves.push({ part: id, width: w - 0.08, slide: 0, dir: hinge === "left" ? 1 : -1 });
      bakePiece(piece, m, solid, glass, part, {
        partOf: (name) => (name === "mv-leaf" ? { part: id, m: at(m, 0, 0, shift) } : { part, m }),
      });
    } else {
      const outside = op.kind === "glass-slider" && line.kind === "glass";
      const v = outside ? -(T + 0.075) : 0;
      if (!outside) casing(solid, m, part, w, "oak");
      const lw = w / 2 + (outside ? 0.03 : 0.002);
      const single = op.kind === "slider";
      for (const q of single ? [1] : [-1, 1]) {
        const width = single ? w + 0.02 : lw;
        const u = single ? 0 : q * (width / 2);
        const id = leafPart(u);
        glassLeaf(solid, glass, at(m, u, 0, v), id, width, {
          colour: outside ? "cream" : "oak", cols: outside ? 1 : single ? 1 : 3, rows: outside ? 1 : single ? 3 : 2, frosted: single, pull: -q,
        });
        door.leaves.push({ part: id, width, slide: q * (single ? w - 0.03 : w / 2 - 0.02), dir: 0 });
      }
      if (outside) solid.mesh(softBox(w * 2 - 0.1, 0.02, 0.07, 0.008), at(m, 0, 0.008, v), 0, C.steel, { rough: 0.4, metal: 0.5 });
    }
    if (op.kind !== "open") { doors.push(door); addTap(m, w, op); }
  }

  /* ---- balcony railing: posts, one hand rail, thin glass ---- */
  for (const line of WALLS) {
    if (line.kind !== "rail") continue;
    const len = line.to - line.from;
    const m = wallFrame(line.axis, (line.from + line.to) / 2, line.at);
    const n = Math.max(2, Math.round(len / 1.9));
    const f = { rough: 0.55 };
    solid.mesh(softBox(len + 0.1, 0.055, 0.1, 0.024), at(m, 0, 0.64, 0), 0, C.oak, f);
    for (let i = 0; i <= n; i++) solid.mesh(softBox(0.06, 0.62, 0.06, 0.02), at(m, -len / 2 + (len * i) / n, 0.31, 0), 0, SKIRT, f);
    solid.mesh(softBox(len, 0.04, 0.05, 0.014), at(m, 0, 0.09, 0), 0, SKIRT, f);
    glass.poly(m, 0, [[-len / 2, 0.11, 0], [len / 2, 0.11, 0], [len / 2, 0.61, 0], [-len / 2, 0.61, 0]], [0, 0, 1], C.glass, { rough: 0.1, alpha: 0.22 });
  }

  /* ---- base of the house and the porch ---- */
  const GROUND = -0.16;
  const front = WALLS.find((w) => w.id === "south")!.openings[0]!;
  const porch = { x: (front.from + front.to) / 2, z: HOME.z2 + T, w: front.to - front.from + 1.1, d: 1.35 };
  const slabBox = (x1: number, z1: number, x2: number, z2: number, y0: number, y1: number, colour: string) => {
    solid.mesh(softBox(x2 - x1, y1 - y0, z2 - z1, 0.03), new THREE.Matrix4().makeTranslation((x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2), 0, colour, { rough: 0.85 });
  };
  const o = 0.16;
  slabBox(HOME.x1 - o, HOME.north - o, HOME.x2 + o, HOME.z2 + o, GROUND - 0.1, -0.012, C.linen);
  const balcony = HOME_ROOMS.find((r) => r.id === "balcony")!.rects[0]!;
  slabBox(balcony[0] - o, balcony[1] - o, balcony[2] + o, HOME.north, GROUND - 0.1, -0.012, C.linen);
  slabBox(porch.x - porch.w / 2, porch.z - 0.1, porch.x + porch.w / 2, porch.z + porch.d, GROUND - 0.1, -0.02, "#e9dfcf");
  slabBox(porch.x - porch.w / 2 - 0.25, porch.z, porch.x + porch.w / 2 + 0.25, porch.z + porch.d + 0.42, GROUND - 0.1, -0.09, "#ddd2c0");
  solid.mesh(softBox(1.05, 0.03, 0.62, 0.014), new THREE.Matrix4().makeTranslation(porch.x, -0.008, porch.z + 0.55), 0, "#b7906c", { rough: 1 });

  /* ---- meshes ---- */
  const body = new THREE.Mesh(solid.build(), parts.solid(true));
  body.name = "shell-solid";
  body.castShadow = body.receiveShadow = true;
  body.customDepthMaterial = parts.depth();
  const panes = new THREE.Mesh(glass.build(), parts.glass());
  panes.name = "shell-glass";
  panes.renderOrder = 3;
  const floor = buildFloors();
  const garden = buildGarden(parts, { ground: GROUND, porch });
  const edges = contactPatches(wallRects(), { soft: 0.26, strength: 0.34, y: 0.005 });
  for (const mesh of [body, panes]) {
    mesh.frustumCulled = false; // parts move, and the house is nearly always in view
    mesh.raycast = () => undefined; // taps go through walls to what is behind them
  }
  group.add(floor, body, panes, edges, garden.group);
  const extras = garden.extras;

  /* ------------------------------------------------------------------ */
  /* Which walls drop                                                    */
  /* ------------------------------------------------------------------ */
  let room: RoomId | null = null;
  let overview = false;
  let started = false;
  const probes = Array.from({ length: 5 }, () => new THREE.Vector2());

  /** Keeps the last room until the target is clearly inside the next one, so walls don't twitch in a doorway. */
  const follow = (x: number, z: number) => {
    const now = roomAt(x, z);
    if (now === room) return;
    if (!room || !now) { room = now; return; }
    const e = 0.18;
    if (roomAt(x + e, z + e) === now && roomAt(x - e, z - e) === now && roomAt(x + e, z - e) === now && roomAt(x - e, z + e) === now) room = now;
  };

  /** Where the look-at point and its surroundings are, kept inside its room. */
  const aim = (t: THREE.Vector3) => {
    const rects = room ? HOME_ROOMS.find((r) => r.id === room)!.rects : null;
    let box: readonly number[] = [HOME.x1, HOME.z1, HOME.x2, HOME.z2];
    if (rects) box = rects.find(([a, b, c, d]) => t.x >= a && t.x <= c && t.z >= b && t.z <= d) ?? rects[0]!;
    const cx = THREE.MathUtils.clamp(t.x, box[0]! + 0.3, box[2]! - 0.3);
    const cz = THREE.MathUtils.clamp(t.z, box[1]! + 0.3, box[3]! - 0.3);
    const d = 1.6;
    probes[0]!.set(cx, cz);
    probes[1]!.set(Math.min(cx + d, box[2]! - 0.3), cz);
    probes[2]!.set(Math.max(cx - d, box[0]! + 0.3), cz);
    probes[3]!.set(cx, Math.min(cz + d, box[3]! - 0.3));
    probes[4]!.set(cx, Math.max(cz - d, box[1]! + 0.3));
  };

  const decide = (p: Panel, cam: THREE.Vector3, whole: boolean): number => {
    const { line } = p;
    const x = line.axis === "x";
    const cp = x ? cam.z : cam.x; // across the wall
    const ca = x ? cam.x : cam.z; // along the wall
    const down = p.goal < FULL;
    if (line.outward !== undefined) {
      /* Outer wall: low whenever the camera is on its outer side. */
      if ((cp - line.at) * line.outward > (down ? -0.5 : 0.15)) return LOW;
      if (whole) return FULL;
    } else if (whole) return HALF;
    /* The near walls of the room we look into. */
    const side = p.rooms[0] === room ? -1 : p.rooms[1] === room ? 1 : 0;
    if (room && side && p.rooms[0] !== p.rooms[1] && (cp - line.at) * -side > (down ? -0.5 : 0.15)) return LOW;
    /* Anything that crosses the line of sight to the target or its surroundings. */
    const m = down ? 0.6 : 0;
    for (const q of probes) {
      const tp = x ? q.y : q.x;
      const ta = x ? q.x : q.y;
      if ((cp - line.at) * (tp - line.at) >= 0) continue;
      const hit = ca + ((ta - ca) * (line.at - cp)) / (tp - cp);
      if (hit > p.from - m && hit < p.to + m) return LOW;
    }
    return FULL;
  };

  /* ------------------------------------------------------------------ */
  /* Doors                                                               */
  /* ------------------------------------------------------------------ */
  let obstacles: readonly Rect[] = [];
  /** World position to the wall's own u, v. */
  const uv = (line: WallLine, x: number, z: number): [number, number] => (line.axis === "x" ? [x, z - line.at] : [z, line.at - x]);

  const sweepBlocked = (d: Door, side: 1 | -1): boolean => {
    const { line } = d.panel;
    const w = d.op.to - d.op.from;
    const hinge = d.op.hinge === "to" ? d.op.to : d.op.from;
    const dir = d.op.hinge === "to" ? -1 : 1;
    return obstacles.some(([x1, z1, x2, z2]) => {
      const [ua, va] = uv(line, x1, z1);
      const [ub, vb] = uv(line, x2, z2);
      for (let i = 1; i <= 8; i++) {
        const a = (i / 8) * (Math.PI / 2);
        for (const r of [w * 0.55, w * 0.95]) {
          const u = hinge + dir * Math.cos(a) * r;
          const v = side * Math.sin(a) * r;
          if (u > Math.min(ua, ub) && u < Math.max(ua, ub) && v > Math.min(va, vb) && v < Math.max(va, vb)) return true;
        }
      }
      return false;
    });
  };

  const NEAR = 1.1;
  const FAR = 1.5;
  /** Pushed open: the leaf starts to move when the hand reaches it, and is out of the way when they step through. */
  const PUSH = 0.95;
  const THROUGH = 0.4;
  const OPEN_ANGLE = (96 * Math.PI) / 180;
  const FLAT = (170 * Math.PI) / 180;
  /** Who is about to use which door with their own hands. */
  const aims = new Map<THREE.Vector3, string>();
  const updateDoor = (d: Door, dt: number, movers: readonly THREE.Vector3[]) => {
    const { op, panel } = d;
    const hinged = d.leaves[0]!.dir !== 0;
    let near = Infinity;
    let from = 0;
    let used = false;
    for (const q of movers) {
      if (aims.get(q) === op.id) {
        const [u, v] = uv(panel.line, q.x, q.z);
        used ||= Math.hypot(Math.max(op.from - u, 0, u - op.to), v) < PUSH + 0.3;
        if (d.held <= 0) continue; // it waits for the hand
      }
      const [u, v] = uv(panel.line, q.x, q.z);
      const du = Math.max(op.from - u, 0, u - op.to);
      const dist = Math.hypot(du, v);
      if (dist < near) { near = dist; from = v; }
    }
    // the front door stands for everybody who goes out or comes in, or one would never see it open
    if (op.kind === "front") used ||= near < PUSH + 0.5;
    const was = d.wantOpen;
    const w = op.to - op.from;
    const hinge = op.hinge === "to" ? op.to : op.from;
    const dir = op.hinge === "to" ? -1 : 1;
    if (d.held > 0) d.held = near < FAR + 0.7 ? HELD : d.held - dt;
    if (d.shut && (near > FAR || Math.abs(near) < 0.28)) d.shut = false; // they have left it, or go through after all
    d.wantOpen = !d.shut && (d.held > 0 || near < (was ? FAR : NEAR));
    if (hinged && was && !d.wantOpen && !d.shut) {
      /* Don't pull the door shut through someone who still stands where it swings. */
      d.wantOpen = movers.some((q) => {
        const [u, v] = uv(panel.line, q.x, q.z);
        return v * d.side > 0 && Math.hypot(u - hinge, v) < w + 0.45;
      });
    }
    if (hinged && d.wantOpen && !was && d.open < 0.05) {
      /* Away from whoever comes, unless someone or something is in the way there. */
      const away = (from > 0 ? -1 : 1) as 1 | -1;
      const crowded = (side: 1 | -1) => movers.some((q) => {
        const [u, v] = uv(panel.line, q.x, q.z);
        return v * side > 0 && Math.hypot(u - hinge, v) < w + 0.3;
      });
      const bad = (side: 1 | -1) => (crowded(side) ? 2 : 0) + (sweepBlocked(d, side) ? 1 : 0);
      d.side = bad(away) <= bad((-away) as 1 | -1) ? away : ((-away) as 1 | -1);
    }
    /* The leaf follows the push: no wider open than they have come, unless it has to swing towards them. */
    const towards = hinged && from * d.side > 0;
    const most01 = d.held > 0 || towards || d.open > 0.98 ? 1 : THREE.MathUtils.clamp((PUSH - near) / (PUSH - THROUGH), 0, 1);
    const goal = !d.wantOpen ? 0 : Math.max(most01, was && near > PUSH ? 1 : 0, Math.min(d.open, 1));
    d.open = d.open < goal ? Math.min(goal, d.open + dt / 0.32) : Math.max(goal, d.open - dt / 0.6);
    const k = d.open * d.open * (3 - 2 * d.open);
    if (hinged) {
      /* Someone turning the corner behind the open door pushes it further, flat against the wall. */
      let most = OPEN_ANGLE;
      for (const q of movers) {
        const [u, v] = uv(panel.line, q.x, q.z);
        const r = Math.hypot(u - hinge, v);
        if (v * d.side <= 0 || r > w + 0.45) continue;
        const a = Math.atan2(v * d.side, (u - hinge) * dir);
        most = Math.max(most, Math.min(FLAT, a + Math.asin(Math.min(1, 0.44 / Math.max(r, 0.44)))));
      }
      d.angle += (most - d.angle) * Math.min(1, dt * 14);
    }
    d.up = THREE.MathUtils.clamp(d.up + (used ? dt / 0.35 : -dt / 0.5), 0, 1);
    for (const leaf of d.leaves) {
      const o4 = parts.move[leaf.part]!;
      const y = parts.move[panel.doorPart]!.y * (1 - d.up * d.up * (3 - 2 * d.up));
      if (leaf.dir) o4.set(0, y, 0, -leaf.dir * d.side * k * d.angle);
      else if (panel.line.axis === "x") o4.set(leaf.slide * k, y, 0, 0);
      else o4.set(0, y, leaf.slide * k, 0);
    }
  };

  /* ---- windows ---- */
  const WIDE = 1.15;
  const updateCasement = (c: Casement, dt: number, t: number) => {
    const y = parts.move[c.panel.part]!.y;
    c.open = THREE.MathUtils.clamp(c.open + (c.want ? dt / 0.9 : -dt / 0.8), 0, 1);
    const k = c.open * c.open * (3 - 2 * c.open);
    // a breath of air: the leaves rock a little, the cloth lifts into the room
    const air = c.open > 0 ? Math.sin(t * 1.3 + c.plan.at) : 0;
    for (const q of c.leaves) parts.move[q.part]!.set(0, y, 0, q.turn * k * (WIDE + 0.03 * air));
    for (const q of c.curtains) parts.move[q.part]!.set(0, y, 0, q.turn * k * (0.2 + 0.09 * air + 0.05 * Math.sin(t * 2.9 + q.turn)));
  };

  /* ------------------------------------------------------------------ */

  const nearestPanel = (x: number, z: number): Panel => {
    let best = panels[0]!;
    let near = Infinity;
    for (const p of panels) {
      const [u, v] = uv(p.line, x, z);
      const d = Math.hypot(Math.max(p.from - u, 0, u - p.to), v);
      if (d < near) { near = d; best = p; }
    }
    return best;
  };

  return {
    group, extras, grow: garden.grow, tall: garden.tall, tapTargets, floors: [floor],
    hang(obj, x, z) { hung.push({ obj, y: obj.position.y, panels: [nearestPanel(x, z)] }); },
    standAll(wallBase) {
      for (const obj of wallBase) {
        const [x, z] = obj.userData.at as [number, number];
        bases.push({ obj, panel: nearestPanel(x, z) });
      }
    },
    hangAll(onWall) {
      for (const [wall, holder] of Object.entries(onWall)) {
        const own = panels.filter((p) => p.line.id === wall);
        for (const obj of holder.children) {
          const room = obj.name.split("@")[0] as RoomId;
          const near = own.filter((p) => p.rooms.includes(room));
          hung.push({ obj, y: obj.position.y, panels: near.length ? near : own });
        }
      }
    },
    setObstacles(rects) { obstacles = rects; },
    setOpen(id, on) {
      const door = doors.find((d) => d.op.id === id);
      if (door) { door.held = on ? HELD : 0; door.shut = !on; return; }
      const c = casements.find((q) => q.plan.id === id);
      if (c) c.want = on;
    },
    aim(who, id) { if (id) aims.set(who, id); else if (aims.size) aims.delete(who); },
    isOpen: (id) => {
      const door = doors.find((d) => d.op.id === id);
      return door ? door.open > 0.5 : (casements.find((q) => q.plan.id === id)?.want ?? false);
    },
    focusRoom: () => room,
    wholeView: () => overview,
    panels: () => panels.map((p) => ({ id: p.id, line: p.line.id, from: p.from, to: p.to, rooms: p.rooms, h: p.h, goal: p.goal })),
    leaves: () => doors.flatMap((d) => d.leaves.map((leaf) => {
      const at0 = parts.pivot[leaf.part]!;
      const mv = parts.move[leaf.part]!;
      const alongX = d.panel.line.axis === "x";
      const x = at0.x + mv.x;
      const z = at0.z + mv.z;
      if (!leaf.dir) {
        const e = leaf.width / 2;
        return { door: d.op.id, open: d.open, line: (alongX ? [x - e, z, x + e, z] : [x, z - e, x, z + e]) as Rect };
      }
      /* Direction of the shut leaf, turned the way the shader turns it. */
      const [ux, uz] = alongX ? [leaf.dir, 0] : [0, leaf.dir];
      const c = Math.cos(mv.w);
      const s = Math.sin(mv.w);
      return { door: d.op.id, open: d.open, line: [x, z, x + (c * ux + s * uz) * leaf.width, z + (c * uz - s * ux) * leaf.width] as Rect };
    })),
    update(dt, t, input) {
      const { camera, target, mode } = input;
      if (input.snap) started = false;
      const dist = camera.distanceTo(target);
      overview = mode === "whole" || (mode !== "preset" && dist > (overview ? 24 : 28));
      follow(target.x, target.z);
      aim(target);
      const ease = 1 - Math.exp(-dt * 13);
      for (const p of panels) {
        p.held += dt;
        const goal = decide(p, camera, overview);
        if (goal !== p.goal && (p.held > 0.35 || !started)) { p.goal = goal; p.held = 0; }
        p.h = started ? p.h + (p.goal - p.h) * ease : p.goal;
        if (Math.abs(p.goal - p.h) < 0.002) p.h = p.goal;
        const sunk = FULL - p.h;
        parts.move[p.part]!.y = -sunk;
        /* Doors and lintels go all the way down, faster, so a doorway in a low wall is simply open. */
        parts.move[p.doorPart]!.y = -Math.min(1, sunk / (FULL - HALF - 0.15)) * (FULL + 0.15);
      }
      for (const { obj, y, panels: on } of hung) {
        let h = FULL;
        for (const p of on) h = Math.min(h, p.h);
        obj.position.y = y - (FULL - h);
        obj.visible = h > 1.5;
      }
      for (const { obj, panel } of bases) obj.position.y = Math.min(0, panel.h - HALF);
      for (const d of doors) updateDoor(d, dt, input.movers);
      for (const c of casements) updateCasement(c, dt, t);
      garden.update(dt, t, camera, target);
      started = true;
    },
  };
}
