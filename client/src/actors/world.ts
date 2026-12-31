/* ------------------------------------------------------------------ */
/* Navigation areas, doorway checks, spot resolution & routing for    */
/* Actors (extracted from actors.ts).                                 */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { HomeBuild, HomeItem } from "../furnish";
import type { AreaId } from "../journey";
import { wrap, type Floor } from "../live";
import { pathLength } from "../mover";
import { NavGrid } from "../nav";
import type { PersonAction } from "../parts/characters/types";
import { getPlace, PLACE_ORIGIN, placeIfBuilt } from "../places";
import { HOME, roomAt, WALLS, wallRects, type Point, type Rect } from "../plan";
import type { PlaceId, SpotId, WorldSpot } from "../sceneTypes";
import { TOWN_BOUNDS, townFloorAt, townObstacles } from "../town/town";

const TAU = Math.PI * 2;

export interface Area {
  id: AreaId;
  bounds: Rect;
  nav: NavGrid;
}

export interface Found {
  area: AreaId;
  spot: WorldSpot;
  /** The place is not built yet. */
  standIn?: boolean;
}

export interface Doors {
  setOpen(id: string, on: boolean): void;
  isOpen(id: string): boolean;
  /** Whoever stands at this point is on the way to open or shut that one by hand: it does not open by itself for them. */
  aim?(who: THREE.Vector3, id: string | null): void;
}

interface Doorway {
  id: string;
  axis: "x" | "z";
  at: number;
  from: number;
  to: number;
  action: PersonAction;
}

function buildHomeDoorways(home: HomeBuild): Doorway[] {
  const doorways: Doorway[] = [];
  for (const w of WALLS) {
    for (const o of w.openings) {
      const key = home.openings.find((q) => q.id === o.id);
      if (key && o.kind !== "open") {
        doorways.push({ id: o.id, axis: w.axis, at: w.at, from: o.from, to: o.to, action: key.action });
      }
    }
  }
  return doorways;
}

function checkDoorAhead(
  doorways: readonly Doorway[], p: { x: number; z: number }, heading: number,
  doors: Doors | null, busy: boolean, except: string | null,
): PersonAction | null {
  for (const d of doorways) {
    if (d.id === except) continue;
    const across = (d.axis === "x" ? p.z : p.x) - d.at;
    const along = d.axis === "x" ? p.x : p.z;
    const dist = Math.abs(across);
    if (dist > 0.95 || dist < 0.3 || along < d.from || along > d.to) continue;
    const way = d.axis === "x" ? Math.cos(heading) : Math.sin(heading);
    if (way * across > -0.6 * dist) continue;
    if (!busy && doors?.isOpen(d.id)) continue;
    return d.action;
  }
  return null;
}

function buildReachableFloor(nav: NavGrid, bounds: Rect): Set<number> {
  const step = 0.16;
  const row = 1000;
  const cell = (v: number, from: number) => Math.round((v - from) / step);
  const seen = new Set<number>();
  const start = nav.nearestOpen([0.2, -2.4]) ?? [0.2, -2.4];
  const queue = [cell(start[1], bounds[1]) * row + cell(start[0], bounds[0])];
  seen.add(queue[0]!);
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]! % row;
    const r = Math.floor(queue[i]! / row);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = (r + dr) * row + c + dc;
      const wx = bounds[0] + (c + dc) * step;
      const wz = bounds[1] + (r + dr) * step;
      if (seen.has(key) || c + dc < 0 || r + dr < 0 || nav.blocked(wx, wz)) continue;
      seen.add(key);
      queue.push(key);
    }
  }
  return seen;
}

function isReachableCell(floor: Set<number>, bounds: Rect, x: number, z: number): boolean {
  const step = 0.16;
  const row = 1000;
  const c = Math.round((x - bounds[0]) / step);
  const r = Math.round((z - bounds[1]) / step);
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) if (floor.has((r + dr) * row + c + dc)) return true;
  }
  return false;
}

function spotBeforeItem(item: HomeItem, near: Point, isOpen: (x: number, z: number) => boolean): WorldSpot | null {
  let best: Point | null = null;
  for (let r = 0; r < 2.4 && !best; r += 0.15) {
    let bestD = Infinity;
    for (let k = 0; k < (r ? 16 : 1); k++) {
      const p: Point = [near[0] + Math.sin((k / 16) * TAU) * r, near[1] + Math.cos((k / 16) * TAU) * r];
      const d = Math.hypot(p[0] - item.x, p[1] - item.z);
      if (d < bestD && roomAt(p[0], p[1]) === item.room && isOpen(p[0], p[1])) { bestD = d; best = p; }
    }
  }
  if (!best) return null;
  return { x: best[0], y: 0, z: best[1], facing: wrap(Math.atan2(item.x - best[0], item.z - best[1])), pose: "stand", approach: best };
}

function resolveItemSpot(home: HomeBuild, ref: string, isOpen: (x: number, z: number) => boolean): WorldSpot | null {
  const dot = ref.indexOf(".");
  const item = home.items[dot < 0 ? ref : ref.slice(0, dot)];
  if (!item) return null;
  const cos = Math.cos(item.ry);
  const sin = Math.sin(item.ry);
  const at = (x: number, z: number): Point => [item.x + x * cos + z * sin, item.z - x * sin + z * cos];
  const { footprint } = item.piece.userData.piece;
  const anchors = item.piece.userData.piece.anchors.filter(
    (q) => !q.name.startsWith("cat") && q.name !== "scratch" && !(q.pose === "sleep" && q.name !== "lie"),
  );
  const name = dot < 0 ? "use" : ref.slice(dot + 1);
  const a = anchors.find((q) => q.name === name) ?? anchors.find((q) => q.name === "use") ?? anchors[0];
  if (!a) return spotBeforeItem(item, at(0, footprint[1] / 2 + 0.4), isOpen);
  const [x, z] = at(a.at[0], a.at[2]);
  if (a.pose === "stand" && a.at[1] < 0.02 && !isOpen(x, z)) return spotBeforeItem(item, [x, z], isOpen);
  const known = home.spots[`item:${item.id}.${a.name}`];
  if (known) return known;
  const approach = at(a.approach[0], a.approach[1]);
  return { x, y: a.pose === "stand" ? a.at[1] : item.y + a.at[1], z, facing: wrap(a.facing + item.ry), pose: a.pose, approach };
}

function findNamedSpot(world: World, id: string): { area: AreaId; spot: WorldSpot } | null {
  if (id.startsWith("item:")) {
    const spot = world.itemSpot(id.slice(5));
    return spot && { area: "home", spot };
  }
  const cut = id.indexOf("/");
  if (cut < 0) {
    const spot = world.home.spots[id];
    return spot ? { area: "home", spot } : null;
  }
  const place = id.slice(0, cut) as PlaceId;
  const key = id.slice(cut + 1);
  const who = key.slice(key.lastIndexOf(".") + 1);
  const { spots, framing } = getPlace(place);
  const spot = spots[key] ?? spots[`main.${who}`];
  if (spot) return { area: place, spot };
  const side = who === "tuan" ? -0.45 : 0.45;
  const [x, z] = world.area(place).nav.nearestOpen([framing.target.x + side, framing.target.z]) ?? [framing.target.x, framing.target.z];
  return { area: place, spot: { x, y: 0, z, facing: 0, pose: "stand", approach: [x, z] } };
}

function pickOpeningSide(world: World, id: string, p: { x: number; z: number }): string {
  const o = world.home.openings.find((q) => q.key === id || q.back === id);
  const a = o && world.home.spots[o.key];
  const b = o?.back && world.home.spots[o.back];
  if (!a || !b) return id;
  const { together } = world.floorOf("home");
  const here = together(p.x, p.z, a.x, a.z);
  if (here !== together(p.x, p.z, b.x, b.z)) return here ? o.key : o.back!;
  const { nav } = world.area("home");
  const way = (s: WorldSpot) => {
    const path = nav.findPath([p.x, p.z], s.approach);
    return path ? pathLength(p, path) : Math.hypot(s.x - p.x, s.z - p.z) + 50;
  };
  return way(b) < way(a) ? o.back! : o.key;
}

function routeOnNav(nav: NavGrid, from: Point, to: Point): Point[] | null {
  const direct = nav.findPath(from, to);
  if (direct) return direct;
  const start = nav.nearestOpen(from);
  if (!start) return null;
  const step = 0.3;
  const seen = new Set<string>();
  const queue: Point[] = [start];
  let best = start;
  let bestD = Infinity;
  for (let q = queue.shift(); q; q = queue.shift()) {
    const d = Math.hypot(q[0] - to[0], q[1] - to[1]);
    if (d < bestD) { bestD = d; best = q; }
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const p: Point = [q[0] + dx, q[1] + dz];
      const key = `${Math.round((p[0] - start[0]) / step)},${Math.round((p[1] - start[1]) / step)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!nav.blocked(p[0], p[1])) queue.push(p);
    }
  }
  return nav.findPath(from, best);
}

function getStandInArea(standIns: Map<PlaceId, Area>, id: PlaceId): Area {
  let s = standIns.get(id);
  if (!s) {
    const [x, z] = PLACE_ORIGIN[id];
    const b: Rect = [x - 2, z - 2, x + 2, z + 2];
    standIns.set(id, (s = { id, bounds: b, nav: new NavGrid(b, []) }));
  }
  return s;
}

export class World {
  private readonly areas = new Map<AreaId, Area>();
  private readonly spots = new Map<string, { area: AreaId; spot: WorldSpot } | null>();
  private readonly solid: Rect[];
  private readonly doorways: Doorway[];
  private readonly standIns = new Map<PlaceId, Area>();
  private catGrid: NavGrid | null = null;
  private robotGrid: NavGrid | null = null;
  private floor: Set<number> | null = null;
  private searches = 0;
  onWheels = false;

  constructor(readonly home: HomeBuild) {
    const living = WALLS.find((w) => w.id === "living-east")!;
    this.solid = [...home.obstacles, ...wallRects(), [living.at, HOME.z1, HOME.x2, HOME.north]];
    const bounds: Rect = [HOME.x1, HOME.z1, HOME.x2, HOME.z2];
    this.areas.set("home", { id: "home", bounds, nav: new NavGrid(bounds, this.solid) });
    this.doorways = buildHomeDoorways(home);
  }

  newFrame(): void { this.searches = 0; }
  maySearch(): boolean { return this.searches++ === 0; }
  doorAhead(p: { x: number; z: number }, heading: number, doors: Doors | null, busy: boolean, except: string | null = null): PersonAction | null {
    return checkDoorAhead(this.doorways, p, heading, doors, busy, except);
  }
  floorOf(id: AreaId): Floor {
    const nav = this.area(id).nav;
    if (id !== "home") return { open: (x, z) => !nav.blocked(x, z), together: () => true };
    const room = (x: number, z: number) => { const r = roomAt(x, z); return r === "hall" ? "kitchen" : r; };
    return { open: (x, z) => this.reachable(x, z), together: (ax, az, bx, bz) => room(ax, az) === room(bx, bz) };
  }
  get catNav(): NavGrid { return (this.catGrid ??= new NavGrid(this.area("home").bounds, this.solid, 0.14)); }
  get robotNav(): NavGrid { return (this.robotGrid ??= new NavGrid(this.area("home").bounds, this.solid, 0.21)); }
  setTown(solid: readonly Rect[]): void { this.areas.set("town", { id: "town", bounds: TOWN_BOUNDS, nav: new NavGrid(TOWN_BOUNDS, solid) }); }
  area(id: AreaId): Area {
    let a = this.areas.get(id);
    if (!a && id === "town") { this.setTown(townObstacles()); a = this.areas.get(id)!; }
    if (!a) {
      const p = placeIfBuilt(id as PlaceId);
      if (!p) return getStandInArea(this.standIns, id as PlaceId);
      this.areas.set(id, (a = { id, bounds: p.bounds, nav: new NavGrid(p.bounds, p.obstacles) }));
    }
    return a;
  }
  floorY(id: AreaId, x: number, z: number): number {
    return id === "home" ? 0 : id === "town" ? townFloorAt(x, z) : (placeIfBuilt(id)?.floorAt?.(x, z) ?? 0);
  }
  resolve(id: SpotId): Found | null {
    const place = id.startsWith("item:") || !id.includes("/") ? null : (id.slice(0, id.indexOf("/")) as PlaceId);
    if (place && !placeIfBuilt(place)) {
      const x = PLACE_ORIGIN[place][0] + (id.endsWith("tuan") ? -0.45 : 0.45);
      const z = PLACE_ORIGIN[place][1];
      return { area: place, spot: { x, y: 0, z, facing: 0, pose: "stand", approach: [x, z] }, standIn: true };
    }
    let r = this.spots.get(id);
    if (r === undefined) this.spots.set(id, (r = findNamedSpot(this, id)));
    return r;
  }
  openingSide(id: string, p: { x: number; z: number }): string { return pickOpeningSide(this, id, p); }
  pointOn(id: string, x: number, y: number, z: number, out: THREE.Vector3): boolean {
    const it = this.home.items[id];
    if (!it) return false;
    const cos = Math.cos(it.ry), sin = Math.sin(it.ry);
    out.set(it.x + x * cos + z * sin, it.y + y, it.z - x * sin + z * cos);
    return true;
  }
  itemSpot(ref: string): WorldSpot | null { return resolveItemSpot(this.home, ref, (x, z) => this.reachable(x, z)); }
  private reachable(x: number, z: number): boolean {
    const { nav, bounds } = this.area("home");
    if (nav.blocked(x, z)) return false;
    this.floor ??= buildReachableFloor(nav, bounds);
    return isReachableCell(this.floor, bounds, x, z);
  }
  route(nav: NavGrid, from: Point, to: Point): Point[] | null { return routeOnNav(nav, from, to); }
}
