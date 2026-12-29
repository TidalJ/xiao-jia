import * as THREE from "three";
import type { Actors, AreaId } from "./actors";
import type { Clearing } from "./clearing";
import type { HomeBuild, HomeItem } from "./furnish";
import { WALL_T, WALLS, type Point, type WallLine } from "./plan";
import type { PlaceBuild, PlaceTap } from "./places";
import type { PlaceId, TapTarget } from "./sceneTypes";
import type { ShellBuild } from "./shell";

/* ------------------------------------------------------------------ */
/* What a finger landed on, and where a thing is on screen.            */
/*                                                                     */
/* Everything that can be tapped is a box. What is in front wins, with */
/* three exceptions people expect: whoever lies or sits in a piece wins*/
/* over the piece, a small thing on a big one wins over the big one,   */
/* and a finger is wider than a point, so something small close to it  */
/* counts as touched. Walls, shut doors and what has gone out of the   */
/* way are respected.                                                  */
/* ------------------------------------------------------------------ */

/** What the view shows at the moment. */
export interface TapView {
  readonly camera: THREE.PerspectiveCamera;
  /** Size of the view, CSS px. */
  readonly width: number;
  readonly height: number;
  readonly area: AreaId;
  readonly actors: Actors | null;
  readonly home: HomeBuild | null;
  readonly shell: ShellBuild;
  readonly place: PlaceBuild | null;
  readonly clearing: Clearing | null;
  readonly robot: { readonly x: number; readonly z: number } | null;
  /** A thing of the place on screen has gone out of the way. */
  goneOutside(tap: PlaceTap): boolean;
  /** Pieces of which only the tall part goes out of the way, and the height that stays. */
  readonly stays: Readonly<Record<string, number>>;
  /** What to say about a piece. */
  lineOf(item: HomeItem, key: string, label: string): string;
}
export interface Taps {
  /** Screen px from the top left corner of the view. Null: only floor, wall or nothing. `keep`: a real tap, whose box `project` goes back to. */
  at(px: number, py: number, keep?: boolean): TapTarget | null;
  /** The floor a tap means: under the finger, or at the foot of the wall it landed on. Null when it points at the sky. */
  floor(px: number, py: number): Point | null;
  /** A piece as if it had been tapped. */
  item(id: string): TapTarget | null;
  /** Where something is on screen, the same px. */
  project(t: TapTarget): { x: number; y: number } | null;
}

/** Someone on or in a piece may be this far behind the side of its box that was hit. */
const IN_PIECE = 0.8;
/** Above this height people behind a counter are seen. */
const COUNTER = 0.8;
/** Largest side of what counts as small. */
const SMALL = 0.62;
/** Half the width of a finger, px, and how the space around it is searched: distance and number of rays. */
const FINGER = 22;
const RINGS: readonly [r: number, n: number][] = [[10, 6], [20, 10]];
/** A target gets room around it until it is about this large, from its middle. */
const COMFORT = 38;
/** From this size on (half of it, px) nobody misses a thing by accident. */
const EASY = 24;
const DOOR_H = 1.85;
const HALF_T = WALL_T / 2;
/** A bubble over something tall stays within reach. */
const HIGHEST = 1.5;
/** How far outside the view something may be. */
const MARGIN = 40;

const DOOR_LABEL: Record<string, string> = {
  "master-door": "主臥門", "bath-door": "衛浴門", "kitchen-slider": "廚房推門", "leisure-door": "休閒室門", "guest-bath-door": "客廁門",
};
const OPENINGS = new Map(WALLS.flatMap((line) => line.openings.map((o) => [o.id, o.kind] as const)));
const LINES: ReadonlyMap<string, WallLine> = new Map(WALLS.map((line) => [line.id, line]));

/** World numbers of something to tap on: middle, largest side, half of the second largest. */
interface Sized { mid: THREE.Vector3; side: number; half: number }
/** A box in the space of its object, turned and moved with it. */
interface Unit extends Sized { o: THREE.Object3D; box: THREE.Box3; inv: THREE.Matrix4; full: number }
interface ItemUnit extends Unit { kind: "item"; item: HomeItem; key: string; label: string; part: boolean }
interface OpeningUnit extends Unit { kind: "door" | "window"; id: string; label: string; clear: boolean; panel: number; leaves: number[][] }
/** Places outside give boxes in world numbers; those of people move. */
interface ThingUnit extends Sized { kind: "thing"; tap: PlaceTap; place: PlaceId; visitor: string | null; body: THREE.Object3D | null }
type AnyUnit = ItemUnit | OpeningUnit | ThingUnit;
interface Found { d: number; half: number; small: boolean; living: boolean; target: TapTarget; unit: AnyUnit | null }
interface Panel { line: WallLine; from: number; to: number; h: number }

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const local = new THREE.Ray();
const ndc = new THREE.Vector2();

function tagOf(o: THREE.Object3D, key: string): unknown {
  for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q.userData[key] !== undefined) return q.userData[key];
  return undefined;
}
/** The boxes themselves are never drawn; what they belong to may be hidden. */
function shown(o: THREE.Object3D): boolean {
  for (let q = o.parent; q; q = q.parent) if (!q.visible) return false;
  return true;
}
/** Takes the size from `v`. */
function sizeOf(u: Sized): void {
  u.side = Math.max(v.x, v.y, v.z);
  u.half = (v.x + v.y + v.z - u.side - Math.min(v.x, v.y, v.z)) / 2;
}
function settle(u: Unit): void {
  u.inv.copy(u.o.matrixWorld).invert();
  u.box.getCenter(u.mid).applyMatrix4(u.o.matrixWorld);
}
function unitOf(o: THREE.Mesh, thick = 0): Unit {
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  const box = o.geometry.boundingBox!.clone().expandByScalar(thick);
  const u: Unit = { o, box, full: box.max.y, inv: new THREE.Matrix4(), mid: new THREE.Vector3(), side: 0, half: 0 };
  o.updateWorldMatrix(true, false);
  box.getSize(v).multiply(w.setFromMatrixScale(o.matrixWorld));
  sizeOf(u);
  settle(u);
  return u;
}
/** Swimmers have no body to find and lie on the water: only the lower part of their box is theirs. */
const lowBox = new THREE.Box3();
function lowOf(u: ThingUnit): THREE.Box3 {
  lowBox.copy(u.tap.box).max.y = u.tap.box.min.y + 0.6;
  return lowBox;
}
/** Distance along the ray to the box, or Infinity. */
function reach(ray: THREE.Ray, u: Unit): number {
  local.copy(ray).applyMatrix4(u.inv);
  return local.intersectBox(u.box, v) ? v.applyMatrix4(u.o.matrixWorld).distanceTo(ray.origin) : Infinity;
}
/** A point above, in or under the box, a little beyond its sides included. */
function holds(u: Unit, p: THREE.Vector3, margin: number): boolean {
  v.copy(p).applyMatrix4(u.inv);
  w.setFromMatrixScale(u.o.matrixWorld);
  return v.x > u.box.min.x - margin / w.x && v.x < u.box.max.x + margin / w.x && v.z > u.box.min.z - margin / w.z && v.z < u.box.max.z + margin / w.z;
}

export function createTaps(view: TapView): Taps {
  const caster = new THREE.Raycaster();
  const { ray } = caster;

  /* ---- everything that can be tapped ---- */
  let items: ItemUnit[] | null = null;
  const openings: OpeningUnit[] = [];
  const things = new WeakMap<PlaceBuild, ThingUnit[]>();
  const itemUnits = (): ItemUnit[] => {
    if (items || !view.home) return items ?? [];
    items = [];
    for (const target of view.home.tapTargets) {
      target.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const key = mesh.isMesh ? tagOf(o, "item") : undefined;
        if (key === undefined) return;
        // the calendar on the fridge has a name of its own but is no piece: it belongs to the fridge
        let item = view.home!.items[String(key)];
        const own = !item;
        for (let q = o.parent; q && !item; q = q.parent) if (q.userData.item !== undefined) item = view.home!.items[String(q.userData.item)];
        if (!item) return;
        const label = String(tagOf(o, "label") ?? item.label);
        items!.push({ ...unitOf(mesh, own ? 0.01 : 0), kind: "item", item, key: own ? String(key) : label !== item.label ? label : item.id, label, part: false });
      });
    }
    // one of several boxes of a piece, smaller than the piece: a tap, a hob, a kettle
    for (const u of items) u.part = u.side < 1 && items.some((q) => q.item === u.item && q.side > u.side * 1.2);
    return items;
  };
  const openingUnits = (panels: readonly Panel[]): OpeningUnit[] => {
    for (const target of view.shell.tapTargets) {
      target.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const door = tagOf(o, "door");
        const id = door ?? tagOf(o, "window");
        const holds = OPENINGS.get(String(id));
        if (id === undefined || holds === "open" || openings.some((q) => q.o === o)) return;
        const u = unitOf(o as THREE.Mesh);
        let panel = 0;
        let near = Infinity;
        panels.forEach((p, i) => {
          const x = p.line.axis === "x";
          const [a, c] = x ? [u.mid.x, u.mid.z] : [u.mid.z, u.mid.x];
          const d = Math.hypot(Math.max(p.from - a, 0, a - p.to), c - p.line.at);
          if (d < near) { near = d; panel = i; }
        });
        const label = String(tagOf(o, "label") ?? DOOR_LABEL[String(id)] ?? (door === undefined ? "窗戶" : "門"));
        openings.push({ ...u, kind: door === undefined ? "window" : "door", id: String(id), label, clear: door === undefined || holds === "glass-slider", panel, leaves: [] });
      });
    }
    return openings;
  };
  const thingUnits = (p: PlaceBuild): ThingUnit[] => {
    let list = things.get(p);
    if (!list) {
      list = p.taps.map((tap): ThingUnit => ({
        kind: "thing", tap, place: p.id, visitor: tap.label.startsWith("npc:") ? tap.label.slice(4) : null, body: null, mid: new THREE.Vector3(), side: 0, half: 0,
      }));
      things.set(p, list);
    }
    return list;
  };
  /** The boxes around the other people are wide and as tall as somebody standing: find the bodies in them. They come one by one. */
  const bodies: THREE.Object3D[] = [];
  let searched: PlaceBuild | null = null;
  const findBodies = (p: PlaceBuild): void => {
    searched = p;
    bodies.length = 0;
    p.group.traverseVisible((o) => { if (o.name === "pick" && (o as THREE.Mesh).isMesh) bodies.push(o); });
    for (const u of thingUnits(p)) {
      if (u.visitor === null) continue;
      u.body = null;
      let near = 0.4;
      u.tap.box.getCenter(u.mid);
      for (const b of bodies) {
        v.setFromMatrixPosition(b.parent!.matrixWorld); // where their feet are, as the box was made
        const d = Math.hypot(v.x - u.mid.x, v.z - u.mid.z);
        if (d < near) { near = d; u.body = b; }
      }
    }
  };

  /* ---- once for every tap ---- */
  let panels: Panel[] = [];
  let doors: OpeningUnit[] = [];
  let pieces: AnyUnit[] = [];
  let people: ThingUnit[] = [];
  const prepare = (): void => {
    const { camera, clearing } = view;
    camera.updateMatrixWorld();
    if (view.area !== "home") {
      panels = [];
      doors = [];
      people = [];
      pieces = [];
      if (!view.place) return;
      findBodies(view.place);
      for (const u of thingUnits(view.place)) {
        if (u.tap.box.max.y < -5) continue; // not there now
        u.tap.box.getCenter(u.mid);
        u.tap.box.getSize(v);
        sizeOf(u);
        if (u.visitor !== null) people.push(u);
        else if (!view.goneOutside(u.tap)) pieces.push(u);
      }
      return;
    }
    people = [];
    panels = view.shell.panels().flatMap(({ line, from, to, h }) => {
      const l = LINES.get(line);
      return l ? [{ line: l, from, to, h }] : [];
    });
    const leaves = view.shell.leaves();
    doors = openingUnits(panels).filter((u) => {
      // they sink with their wall, doors a little sooner
      if ((panels[u.panel]?.h ?? 9) < (u.kind === "door" ? 1.5 : 1.7) || !shown(u.o)) return false;
      settle(u);
      u.leaves = leaves.filter((q) => q.door === u.id && q.open > 0.35).map((q) => [...q.line]);
      return true;
    });
    pieces = itemUnits().filter((u) => {
      if (!shown(u.o)) return false;
      settle(u);
      u.box.max.y = u.full;
      if (!clearing?.isGone(u.item.id)) return true;
      // of a bed or a desk only the tall part goes
      const low = view.stays[u.item.id];
      if (low === undefined) return false;
      u.box.max.y = Math.min(u.full, v.set(u.mid.x, low, u.mid.z).applyMatrix4(u.inv).y);
      return true;
    });
  };

  /* ---- one ray ---- */
  const aim = (px: number, py: number): void => {
    ndc.set((px / view.width) * 2 - 1, 1 - (py / view.height) * 2);
    caster.setFromCamera(ndc, view.camera);
  };
  /** The nearest wall that cannot be seen through, as it stands now. */
  let wallAt = Infinity;
  let wall: Panel | null = null;
  const findWall = (): void => {
    wallAt = Infinity;
    wall = null;
    const { origin: o, direction: d } = ray;
    for (const p of panels) {
      if (p.line.kind !== "solid") continue;
      const x = p.line.axis === "x";
      const over = x ? d.z : d.x;
      const t = (p.line.at - (x ? o.z : o.x)) / over;
      if (!(t > 0) || t >= wallAt) continue;
      const y = o.y + d.y * t;
      const u = x ? o.x + d.x * t : o.z + d.z * t;
      // the top of the wall has a width: what comes down on it does not get past
      if (y < 0 || y + (d.y / Math.abs(over)) * HALF_T > p.h || u < p.from - HALF_T || u > p.to + HALF_T) continue;
      if (y < DOOR_H && p.line.openings.some((q) => u > q.from && u < q.to)) continue;
      wallAt = t;
      wall = p;
    }
  };
  /** Hidden by the wall. What hangs on it reaches into it: there it counts on which side it is. */
  const behindWall = (d: number, at: THREE.Vector3): boolean => {
    if (!wall || d < wallAt - 0.3) return false;
    if (d > wallAt + 0.05) return true;
    const x = wall.line.axis === "x";
    return ((x ? at.z : at.x) - wall.line.at) * ((x ? ray.origin.z : ray.origin.x) - wall.line.at) < 0;
  };
  /** An open door is only its leaf; through the doorway one taps what is behind. */
  const reachDoor = (u: OpeningUnit): number => {
    if (!u.leaves.length) return reach(ray, u);
    let best = Infinity;
    const { origin: o, direction: d } = ray;
    for (const [x1, z1, x2, z2] of u.leaves as [number, number, number, number][]) {
      const ex = x2 - x1, ez = z2 - z1;
      const det = d.x * ez - d.z * ex;
      if (Math.abs(det) < 1e-4) continue;
      const t = ((x1 - o.x) * ez - (z1 - o.z) * ex) / det;
      const k = ((x1 - o.x) * d.z - (z1 - o.z) * d.x) / det;
      const y = o.y + d.y * t;
      if (t > 0 && k > -0.03 && k < 1.03 && y > 0 && y < DOOR_H && t < best) best = t;
    }
    return best;
  };
  const look = (px: number, py: number): Found | null => {
    aim(px, py);
    findWall();
    // pieces
    let piece: AnyUnit | null = null;
    let near = Infinity;
    const far = new Map<AnyUnit, number>();
    for (const u of pieces) {
      let d: number;
      if (u.kind === "thing") d = ray.intersectBox(u.tap.box, v) ? v.distanceTo(ray.origin) : Infinity;
      else d = reach(ray, u);
      if (d === Infinity || behindWall(d, u.mid)) continue;
      far.set(u, d);
      if (d < near) { near = d; piece = u; }
    }
    // the small one on the big one, or in it
    for (let again = true; piece && again;) {
      again = false;
      for (const [u, d] of far) {
        if (u === piece || !inside(piece, u.mid, 0.1)) continue;
        // parts of one piece lie side by side in its surface: a dishwasher is not under the sink above it
        const parts = u.kind === "item" && piece.kind === "item" && u.item === piece.item;
        if (parts ? u.side >= piece.side || d > near + 0.15 : u.side > piece.side * 0.75 || d > near + 0.9) continue;
        piece = u;
        near = d;
        again = true;
        break;
      }
    }
    // doors and windows
    let door: OpeningUnit | null = null;
    let doorAt = Infinity;
    for (const u of doors) {
      const d = u.kind === "door" ? reachDoor(u) : reach(ray, u);
      if (d < doorAt && d < wallAt + 0.3) { doorAt = d; door = u; }
    }
    // whoever is there
    let who: Found | null = null;
    const alive = (d: number, half: number, at: THREE.Vector3, target: TapTarget, unit: AnyUnit | null = null): void => {
      if (d > wallAt + 0.05 || (who && d > who.d)) return;
      if (door && doorAt < d - 0.2 && !door.clear && !door.leaves.length) return;
      // the boxes of the places outside are rough ones, and what stands before the camera has made way: they hide nobody
      if (piece && piece.kind !== "thing" && d > near + (piece.side > SMALL ? IN_PIECE : 0.2) && !inside(piece, at, 0.1)) {
        // the box of a counter is as tall as what stands on it: whoever is close by looks over it
        if (piece.side < 1 || ray.at(d, w).y < COUNTER || !inside(piece, at, 0.35)) return;
      }
      who = { d, half, small: true, living: true, target, unit };
    };
    const { actors } = view;
    for (const u of people) {
      let d = Infinity;
      if (u.body) d = caster.intersectObject(u.body, false)[0]?.distance ?? Infinity;
      else if (ray.intersectBox(lowOf(u), v)) d = v.distanceTo(ray.origin);
      if (d < Infinity) alive(d, 0.27, u.mid, { kind: "visitor", id: u.visitor! }, u);
    }
    if (actors) {
      for (const p of actors.people) {
        if (p.area !== view.area) continue;
        const h = caster.intersectObjects(p.char.pickTargets, false)[0];
        if (h) alive(h.distance, 0.27, p.pos, { kind: "person", who: p.who });
      }
      if (actors.baby.visible && (view.area === "home" || view.area === "hospital")) {
        const h = caster.intersectObject(actors.baby, true)[0];
        if (h) alive(h.distance, 0.3, actors.baby.position, { kind: "baby" });
      }
      if (view.area === "home") {
        const h = caster.intersectObjects(actors.cat.char.pickTargets, false)[0];
        const before = who as Found | null;
        // on a lap she is a little further back than the arms around her
        if (h && before && h.distance < before.d + 0.3) who = null;
        if (h) alive(h.distance, 0.2, actors.cat.pos, { kind: "cat" });
        who ??= before;
      }
    }
    if (who) return who;
    if (door && doorAt < near) {
      return { d: doorAt, half: 0.1, small: door.leaves.length > 0, living: false, target: { kind: door.kind, id: door.id, label: door.label }, unit: door };
    }
    if (!piece) return null;
    const small = piece.side <= SMALL || (piece.kind === "item" && piece.part);
    return { d: near, half: piece.half, small, living: false, target: targetOf(piece as ItemUnit | ThingUnit), unit: piece };
  };
  const inside = (u: AnyUnit, p: THREE.Vector3, margin: number): boolean => (u.kind === "thing"
    ? p.x > u.tap.box.min.x - margin && p.x < u.tap.box.max.x + margin && p.z > u.tap.box.min.z - margin && p.z < u.tap.box.max.z + margin
    : holds(u, p, margin));

  const targetOf = (u: ItemUnit | ThingUnit): TapTarget => {
    if (u.kind === "thing") return { kind: "thing", place: u.place, label: u.tap.label, ...(u.tap.step !== undefined && { step: u.tap.step }) };
    const { item, label, key } = u;
    if (item.id === "vacuum" || item.id === "vacuum-dock") return { kind: "vacuum" };
    return { kind: "item", id: item.id, label, line: view.lineOf(item, key, label) };
  };

  /** px of half a thing of this size at this distance. */
  const px = (half: number, d: number): number => (half * view.height) / (2 * Math.tan(THREE.MathUtils.degToRad(view.camera.fov / 2)) * d);
  let kept: AnyUnit | null = null;
  const same = (a: TapTarget, b: TapTarget): boolean => {
    if (a.kind !== b.kind) return false;
    if (a.kind === "person") return a.who === (b as typeof a).who;
    if (a.kind === "item") return a.id === (b as typeof a).id && a.label === (b as typeof a).label;
    if (a.kind === "thing") return a.label === (b as typeof a).label;
    return !("id" in a) || a.id === (b as typeof a).id;
  };
  const at = (x: number, y: number): Found | null => {
    prepare();
    const exact = look(x, y);
    if (exact && (exact.living || exact.small || (exact.target.kind !== "door" && exact.target.kind !== "window" && px(exact.half, exact.d) < EASY))) return exact;
    for (const [r, n] of RINGS) {
      let best: Found | null = null;
      let most = 0;
      const votes: { f: Found; n: number }[] = [];
      for (let k = 0; k < n; k++) {
        const a = ((k + r / 40) / n) * Math.PI * 2;
        const f = look(x + Math.sin(a) * r, y + Math.cos(a) * r);
        if (!f || !(f.living || f.small) || r > Math.min(FINGER, Math.max(RINGS[0]![0], COMFORT - px(f.half, f.d)))) continue;
        // another part of the piece that was hit is only taken from close by
        if (exact?.unit?.kind === "item" && f.unit?.kind === "item" && exact.unit.item === f.unit.item && r > RINGS[0]![0]) continue;
        const had = votes.find((q) => same(q.f.target, f.target));
        const count = had ? ++had.n : (votes.push({ f, n: 1 }), 1);
        if (count > most) { most = count; best = f; }
      }
      if (best) return best;
    }
    return exact;
  };

  /* ---- where things are on screen ---- */
  const spot = (): { x: number; y: number } | null => {
    const { camera, width, height } = view;
    v.applyMatrix4(camera.matrixWorldInverse);
    if (v.z > -camera.near) return null;
    v.applyMatrix4(camera.projectionMatrix);
    const x = ((v.x + 1) / 2) * width;
    const y = ((1 - v.y) / 2) * height;
    return x < -MARGIN || y < -MARGIN || x > width + MARGIN || y > height + MARGIN ? null : { x, y };
  };
  const above = (u: Unit): void => {
    u.box.getCenter(v);
    v.y = u.full;
    v.applyMatrix4(u.o.matrixWorld);
    v.y = Math.min(HIGHEST, v.y + 0.06);
  };

  return {
    at(x, y, keep = false) {
      const f = at(x, y);
      if (keep) kept = f?.unit ?? null;
      return f?.target ?? null;
    },
    floor(x, y) {
      prepare();
      aim(x, y);
      findWall();
      const { origin: o, direction: d } = ray;
      if (wall) {
        const p = ray.at(wallAt, v);
        const along = wall.line.axis === "x";
        const side = Math.sign((along ? o.z : o.x) - wall.line.at) * 0.4;
        return along ? [p.x, wall.line.at + side] : [wall.line.at + side, p.z];
      }
      if (d.y > -0.01) return null;
      const k = -o.y / d.y;
      return [o.x + d.x * k, o.z + d.z * k];
    },
    item(id) {
      const item = view.home?.items[id];
      if (!item) return null;
      if (id === "vacuum" || id === "vacuum-dock") return { kind: "vacuum" };
      return { kind: "item", id, label: item.label, line: view.lineOf(item, id, item.label) };
    },
    project(t) {
      const { area, actors } = view;
      switch (t.kind) {
        case "person": {
          const p = actors?.[t.who];
          if (!p || p.area !== area) return null;
          p.char.headTop(v).y += 0.08;
          return spot();
        }
        case "baby":
          if (!actors || !actors.baby.visible) return null;
          v.copy(actors.baby.position); v.y += 0.95;
          return spot();
        case "cat":
          if (!actors || area !== "home") return null;
          actors.cat.char.headTop(v).y += 0.08;
          return spot();
        case "visitor": {
          if (!view.place) return null;
          if (searched !== view.place) findBodies(view.place);
          for (const u of thingUnits(view.place)) {
            if (u.visitor !== t.id) continue;
            const { box } = u.tap;
            if (box.max.y < -5) return null;
            if (u.body) {
              // the taller end of the capsule from the hips to the head
              u.body.localToWorld(v.set(0, 0.67, 0));
              u.body.localToWorld(w.set(0, -0.67, 0));
              if (w.y > v.y) v.copy(w);
              v.y += 0.1;
            } else box.getCenter(v).y = box.min.y + 0.8;
            return spot();
          }
          return null;
        }
        case "vacuum":
          if (area !== "home" || !view.robot) return null;
          v.set(view.robot.x, 0.2, view.robot.z);
          return spot();
        case "item": {
          const item = view.home?.items[t.id];
          if (!item || area !== "home") return null;
          if (kept?.kind === "item" && kept.item === item && kept.label === t.label) above(kept);
          else {
            let best: ItemUnit | null = null;
            for (const u of itemUnits()) if (u.item === item && u.label === t.label && (!best || u.side < best.side)) best = u;
            if (best) above(best);
            else v.set(item.x, Math.min(HIGHEST, item.y + Math.max(0, item.bounds.max.y) + 0.06), item.z);
          }
          return spot();
        }
        case "door": case "window":
          if (area !== "home") return null;
          if (!openings.length) prepare();
          for (const u of openings) if (u.id === t.id && u.kind === t.kind) { v.copy(u.mid).y = 1.2; return spot(); }
          return null;
        case "thing": {
          if (t.place !== area || !view.place) return null;
          if (kept?.kind === "thing" && kept.place === t.place && kept.tap.label === t.label) {
            kept.tap.box.getCenter(v).y = kept.tap.box.max.y;
            return spot();
          }
          let out: { x: number; y: number } | null = null;
          for (const u of thingUnits(view.place)) {
            if (u.tap.label !== t.label) continue;
            u.tap.box.getCenter(v).y = u.tap.box.max.y;
            out ??= spot();
          }
          return out;
        }
        case "floor":
          v.set(t.x, 0, t.z);
          return spot();
      }
    },
  };
}
