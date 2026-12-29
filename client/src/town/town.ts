import * as THREE from "three";
import { buildSea, HOLE } from "./coast";
import { smooth } from "./ease";
import { plantTown, type Plot } from "./green";
import { Bricks, lightDiscs, SignSheet, TownPaint, WHOLE } from "./mesh";
import { OUTSIDES } from "./outsides";
import { ENTRY, houseObstacles, PLACE_ORIGIN, PLACES, TOWN_BOUNDS, TOWN_DOORS, townFloorAt, type Entry, type TownId } from "./plan";
import { layStreets } from "./street";
import type { Site } from "./types";
import { GROUND_HOLE } from "../parts/pool/place";
import type { Rect } from "../plan";
import { SKY } from "../stage";

/* ------------------------------------------------------------------ */
/* The town: streets, houses with closed outsides, doors, green, lamps. */
/* It is put together in small steps. The rich inside of a place is not */
/* part of it: whoever shows one calls setInside, and its house opens   */
/* from the top like a doll's house.                                    */
/* ------------------------------------------------------------------ */

export * from "./plan";

export interface Town {
  group: THREE.Group;
  bounds: Rect;
  /** Street level: houses solid with gaps at their doors, hedges, street furniture. */
  obstacles: Rect[];
  /** That house opens, all others show their closed outsides; null = all closed. `now` skips the movement. */
  setInside(id: TownId | null, now?: boolean): void;
  setDoor(id: TownId, open: boolean): void;
  isDoorOpen(id: TownId): boolean;
  /** The closed house a ray meets first (a tap on it means: go there); null = none. */
  pick(ray: THREE.Ray): TownId | null;
  update(dt: number, t: number, night: boolean, focus: THREE.Vector3): void;
}

/** All that is in the way in the street; plain numbers, there before the town is built. */
export const townObstacles = (): Rect[] => houseObstacles();

interface House { id: TownId; no: number; mesh: THREE.Mesh | null; high: number; /** 0 closed .. 1 open */ open: number; goal: number; door: number;
  doorGoal: number; leaves: { leaf: number; turn: number; dx: number }[] }

export function* buildTown(): Generator<void, Town> {
  const group = new THREE.Group();
  group.name = "town";
  const signs = new SignSheet();
  const paint = new TownPaint(signs);
  const lights: [number, number, number][] = [];
  const obstacles = townObstacles();
  yield;

  const street = new Bricks();
  yield* layStreets(street);
  const ground = paint.mesh(street, "town-streets", true);
  ground.castShadow = false;
  group.add(ground);
  yield;

  const houses: House[] = [];
  const ids: TownId[] = ["home", ...PLACES];
  for (const [i, id] of ids.entries()) {
    const h: House = { id, no: i + 1, mesh: null, high: 0, open: id === "home" ? 1 : 0, goal: id === "home" ? 1 : 0, door: 0, doorGoal: 0, leaves: [] };
    houses.push(h);
    const [ox, oz] = id === "home" ? [0, 0] : PLACE_ORIGIN[id];
    const entry: Entry = id === "home" ? { x: TOWN_DOORS.home.outside[0], w: 1.5, z: 11.5, in: 10.6, out: 12.5, label: "家" } : ENTRY[id];
    const b = new Bricks(h.no, [ox, oz]);
    const leaf = (x: number, z: number, turn: number, dx: number) => { b.leaf = paint.leaf(ox + x, 0, oz + z); h.leaves.push({ leaf: b.leaf, turn, dx }); };
    const site: Site = {
      b, entry, paint,
      hinge: (x, z, turn) => leaf(x, z, turn, 0),
      slide: (dx) => leaf(0, 0, 0, dx),
      done: () => { b.leaf = 0; },
      sign: (text, w, hh, at, look, ry = 0) => b.sign(signs.add(text, w, hh, look), w, hh, at, ry),
      solid: (x, z, w, d) => obstacles.push([ox + x - w / 2, oz + z - d / 2, ox + x + w / 2, oz + z + d / 2]),
      light: (x, z, r = 2) => lights.push([ox + x, oz + z, r]),
    };
    OUTSIDES[id](site);
    if (!b.triangles) continue;
    yield;
    h.mesh = paint.mesh(b, `town-${id}`);
    h.mesh.geometry.computeBoundingBox();
    h.high = h.mesh.geometry.boundingBox!.max.y;
    group.add(h.mesh);
    yield;
  }

  /* green and furniture in three parts, west, middle and east, so that what is off screen costs nothing */
  const plots = [0, 1, 2].map((): Plot => ({ b: new Bricks(), obstacles, lights }));
  yield* plantTown((x) => plots[x < -16 ? 0 : x < 25 ? 1 : 2]!);
  const green: THREE.Mesh[] = [];
  for (const [i, p] of plots.entries()) {
    const m = paint.mesh(p.b, `town-green-${i}`);
    green.push(m);
    group.add(m);
    yield;
  }
  const sea = buildSea();
  const glow = lightDiscs(lights, townFloorAt);
  group.add(sea.mesh, glow);
  return handle({ group, obstacles, houses, green, sea, glow, paint });
}

interface Parts {
  group: THREE.Group; obstacles: Rect[]; houses: House[]; green: THREE.Mesh[]; sea: ReturnType<typeof buildSea>; glow: THREE.Mesh; paint: TownPaint;
}
/** What the view does with the finished town. */
function handle({ group, obstacles, houses, green, sea, glow, paint }: Parts): Town {
  /** The basin of the pool goes down below the grass. */
  const basin = [PLACE_ORIGIN.pool[0] + GROUND_HOLE[0], PLACE_ORIGIN.pool[1] + GROUND_HOLE[1], PLACE_ORIGIN.pool[0] + GROUND_HOLE[2],
    PLACE_ORIGIN.pool[1] + GROUND_HOLE[3]] as const;
  const of = new Map(houses.map((h) => [h.id, h]));

  return {
    group, bounds: TOWN_BOUNDS, obstacles,
    setInside(id, now = false) {
      for (const h of houses) {
        h.goal = h.id === id ? 1 : 0;
        if (now) h.open = h.goal;
      }
      // from inside a house one never sees where the trees of the street throw their shadows
      for (const m of green) m.castShadow = id === null;
    },
    setDoor(id, open) { of.get(id)!.doorGoal = open ? 1 : 0; },
    isDoorOpen: (id) => { const h = of.get(id)!; return h.doorGoal === 1 && h.door > 0.55; },
    pick(ray) {
      const box = new THREE.Box3(), hit = new THREE.Vector3();
      let best: TownId | null = null, d = Infinity;
      for (const h of houses) {
        if (!h.mesh || h.goal > 0) continue;
        box.copy(h.mesh.geometry.boundingBox!);
        // the park and the beach are flat: their ground counts, not the air above
        if (h.id === "play" || h.id === "travel" || h.id === "garden") box.max.y = 0.6;
        if (ray.intersectBox(box, hit) && hit.distanceTo(ray.origin) < d) { d = hit.distanceTo(ray.origin); best = h.id; }
      }
      return best;
    },
    update(dt, t, _night, focus) {
      sea.update(t);
      glow.visible = SKY.night.value > 0.02;
      if (of.get("pool")!.open > 0.2) HOLE.value.set(...basin); else HOLE.value.set(0, 0, 0, 0);
      paint.focus.set(focus.x, focus.y, focus.z, 0.2);
      for (const h of houses) {
        h.open += Math.sign(h.goal - h.open) * Math.min(Math.abs(h.goal - h.open), dt / 0.7);
        h.door += Math.sign(h.doorGoal - h.door) * Math.min(Math.abs(h.doorGoal - h.door), dt / 0.45);
        const k = smooth(h.door);
        for (const l of h.leaves) paint.move[l.leaf]!.set(l.dx * k, 0, 0, l.turn * k);
        if (!h.mesh) continue;
        h.mesh.visible = h.open < 1;
        h.mesh.castShadow = h.open < 0.4;
        paint.cut[h.no] = h.open <= 0 ? WHOLE : h.high * (1 - smooth(h.open)) - 0.02;
      }
    },
  };
}
