/* The swimming pool, finished and laid out. Origin at the centre of the deck, entrance at +Z, camera from +Z and above.
   The basin goes down to y = -1.25: leave out any ground plane above that, or cut a hole (see GROUND_HOLE). */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Anchor, type Piece } from "../shared/kit";
import { BENCH, FLOOR, LANES, PLACE, POOL, STEPS, WATER_Y, finish } from "./dims";
import { buildBeachBag, buildBoardRack, buildLounger, buildPlanter, buildShower, buildSideTable, buildTowelShelf, buildUmbrella } from "./deck";
import { facadeSteps, buildGate, buildHedge, buildLowWall } from "./facade";
import { buildGuardChair, buildHandrail, buildLadder, buildRescuePost, buildStartBlock, type LaneNo } from "./guard";
import { bodySteps, buildGuardFigure, buildSwimmer, type GuardCue, type PoolFigure } from "./people";
import { lanePath, PACE, type LaneState, type Stroke } from "./swim";
import { waterSteps, type Water } from "./water";
import { buildPathLight } from "../night/lights";

type Rect = [x: number, z: number, w: number, d: number];
export interface Place { group: THREE.Group; size: [number, number]; obstacles: Rect[]; spots: Record<string, Anchor>; people: { kind: string; at: Anchor; does: string }[]; update?: (t: number, night: boolean) => void }
export interface PoolPlace extends Place {
  /** what the player can tap: the game's own labels and texts, boxes as [x, y, z, w, h, d] (centre, size) */
  targets: { label: string; toast: string; boxes: [number, number, number, number, number, number][] }[];
  /** `obstacles` closes the whole pool, for figures that only walk on the flat. With these ones a figure can wade in over the steps: set its y from groundAt(). */
  wading: Rect[];
  /** height of the floor under a walking figure: deck 0, steps, shallow bay, deep end */
  groundAt(x: number, z: number): number;
  /** corner points [x, y, z] from the deck to a spot in the water; walk them in order, backwards to get out */
  ways: Record<string, [number, number, number][]>;
  /** The two characters in the front lane. who 0 = 小團, 1 = 小鼠: they swim one behind the other on their own half of the lane. Put root at (x, y, z), rotation.y = yaw, and give swimPose(stroke, t, phase, turn) the same values. */
  swimPair(who: 0 | 1, t: number, stroke?: "free" | "breast"): LaneState & { y: number; z: number; phase: number };
  /** Tell the water where a character is (root in the place's own axes) so that rings, wake and splashes follow it. slot 0 or 1; how = null when it left the water. */
  wet(slot: 0 | 1, how: "stand" | "sit" | Stroke | null, x?: number, z?: number, yaw?: number): void;
  water: Water; swimmers: PoolFigure[]; guard: PoolFigure; guardCue: GuardCue;
  /** Lying on a lounger: turn root.rotation.x of the character to this and lift root by lieLift, then the back follows the raised back rest. Set both to 0 again when it gets up. */
  lieTilt: number; lieLift: number;
  /** k 0..1 for "doors" (changing rooms) and "shower" */ use(what: "doors" | "shower", k: number): void;
}
/** Hole a ground plane needs so that the basin shows: x0, z0, x1, z1 in the place's axes */
export const GROUND_HOLE = [STEPS.x - STEPS.r - 0.2, POOL.z0 - 0.2, POOL.x1 + 0.2, POOL.z1 + 0.2] as const;

const HX = PLACE.w / 2, HZ = PLACE.d / 2, BACK = -HZ + 0.02;
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

export interface PoolOptions { /** false: without the four swimmers and the lifeguard */ people?: boolean }
/** The finished place at once. */
export function buildPlace(o: PoolOptions = {}): PoolPlace { return finish(steps(o)); }

/** Same result as mergeStatic() in the kit, one piece and one material at a time. */
function* melt(root: THREE.Group): Generator<void, void> {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), by = new Map<THREE.Material, { gs: THREE.BufferGeometry[]; cast: boolean; n: number }>(), drop: THREE.Mesh[] = [];
  const walk = (q: THREE.Object3D) => {
    if (q.name.startsWith("mv-")) return;
    if (q instanceof THREE.Mesh && !Array.isArray(q.material)) {
      let g = (q.geometry as THREE.BufferGeometry).clone().applyMatrix4(M.multiplyMatrices(inv, q.matrixWorld)); if (g.index) g = g.toNonIndexed();
      for (const a of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(a)) g.deleteAttribute(a);
      const e = by.get(q.material) ?? { gs: [], cast: false, n: 0 }; e.gs.push(g); e.cast ||= q.castShadow; e.n += g.attributes.position!.count; by.set(q.material, e); drop.push(q);
    }
    for (const c of q.children) walk(c);
  };
  let work = 0; for (const c of [...root.children]) { const n = drop.length; walk(c); work += drop.length - n; if (work > 24) { work = 0; yield; } }
  yield; for (const m of drop) m.removeFromParent();
  work = 0; for (const [m, e] of by) { const g = mergeGeometries(e.gs, false); if (!g) continue; const q = new THREE.Mesh(g, m); q.castShadow = e.cast; q.receiveShadow = true; root.add(q); work += e.n; if (work > 24000) { work = 0; yield; } }
}

/** How many steps there are; check.ts tells when it has to change. */
export const STEP_COUNT = 123;
/** The place in small steps, for a loading screen: `const g = steps(); let r = g.next();` then one or more `g.next()` a frame until `r.done`; `r.value` is the share that is done (0..1) and, at the end, the place itself. */
export function* steps(o: PoolOptions = {}): Generator<number, PoolPlace> {
  let done = 0; const tick = () => Math.min(0.99, ++done / STEP_COUNT);
  /** pass on the steps of something bigger */
  function* each<T>(g: Generator<void, T>): Generator<number, T> { let r = g.next(); while (!r.done) { yield tick(); r = g.next(); } return r.value; }
  const group = new THREE.Group(), fixed = new THREE.Group(); group.name = "pool"; fixed.name = "pool-things"; group.add(fixed);
  const water = yield* each(waterSteps()); group.add(water.group); yield tick();
  const obstacles: Rect[] = [], spots: Record<string, Anchor> = {};
  /** put a piece down; its footprint becomes an obstacle, its anchors become spots */
  const set = (p: Piece, x: number, z: number, ry = 0, names: Record<string, string> = {}, solid = true, y = 0): Piece => {
    p.position.set(x, y, z); p.rotation.y = ry; fixed.add(p);
    const i = p.userData.piece, [w, d] = i.footprint, c = Math.cos(ry), s = Math.sin(ry), ac = Math.abs(c), as = Math.abs(s);
    if (solid && w > 0) obstacles.push([x, z, w * ac + d * as, w * as + d * ac]);
    for (const a of i.anchors) { const n = names[a.name]; if (!n) continue; const T = (px: number, pz: number): [number, number] => [x + px * c + pz * s, z - px * s + pz * c], at = T(a.at[0], a.at[2]); spots[n] = { ...a, name: n, at: [at[0], y + a.at[1], at[1]], facing: a.facing + ry, approach: T(a.approach[0], a.approach[1]) }; }
    return p;
  };

  /** nothing moves in this copy: its parts can melt into the rest, which saves draw calls */
  const still = (p: Piece): Piece => { p.userData.animate?.(0.22, 0); p.traverse((q) => { if (q.name.startsWith("mv-")) q.name = q.name.slice(3); }); return p; };

  /* back: the pool house, sun loungers in two pairs */
  const house = yield* each(facadeSteps(PLACE.w)); set(house, 0, BACK, 0, { "door-a": "changing-a", "door-b": "changing-b" }, false); obstacles.push([0, BACK + 0.24, PLACE.w, 0.48]); yield tick();
  const canopies: Piece[] = [], LZ = -5.72;
  for (const [i, [px, a, b]] of [[-2.5, "butter", "sage"], [2.7, "sage", "butter"]].entries()) {
    const x = px as number, n = i * 2 + 1;
    for (const [k, s] of [[0, -1], [1, 1]] as const) { set(still(buildLounger((k ? b : a) as "sage")), x + s * 0.82, LZ, 0, { lie: `lounger-${n + k}` }); spots[`lounger-${n + k}`]!.approach = [x + s * 0.82, LZ + 1.3]; yield tick(); }
    canopies.push(set(buildUmbrella("apricot", "cream"), x, -6.62, i ? 0.25 : 0.1)); yield tick(); set(buildSideTable(), x, LZ + 0.02, i ? 0.6 : -0.4); yield tick();
  }
  set(buildBeachBag(), -1.02, -5.22, 0.15);
  set(buildPlanter("palm", 1.12), 0.1, -7.0, 0.5); yield tick(); set(buildPlanter("palm", 1.0), 5.5, -7.05, 2.2); set(buildPlanter("bush", 0.95), -4.55, -7.1, 1); yield tick();
  const shower = set(buildShower(), -9.05, -6.75, 0.5, { use: "shower" }); spots.shower!.approach = [-9.05 + Math.sin(0.5) * 1.0, -6.75 + Math.cos(0.5) * 1.0]; yield tick();
  set(buildTowelShelf(), 6.95, -7.24, 0); yield tick();

  /* right side: lifeguard, starting blocks, boards */
  const chair = set(buildGuardChair(), 8.55, -5.35, -0.86, { guard: "guard-seat" }); yield tick();
  LANES.z.forEach((z, i) => set(buildStartBlock((i + 1) as LaneNo, Math.PI / 2), POOL.x1 + 0.62, z, -Math.PI / 2, { dive: `block-${i + 1}` })); yield tick();
  set(buildBoardRack(), HX - 0.55, 0.9, -Math.PI / 2); yield tick();

  /* front and edges */
  set(buildLadder(), -4.5, POOL.z1, Math.PI, {}, false); set(buildHandrail(), STEPS.x - STEPS.r - 0.3, STEPS.z, Math.PI / 2, {}, false);
  set(buildRescuePost(), 5.2, 4.75, 0.35); yield tick();
  set(buildGate(1.8), 0, HZ - 0.24, 0, { enter: "entrance" }, false); spots.entrance!.approach = [0, HZ - 1.1]; for (const s of [-1, 1]) obstacles.push([s * 1.08, HZ - 0.24, 0.36, 0.36]); yield tick();
  for (const s of [-1, 1]) { set(buildHedge(7.4), s * 5.3, HZ - 0.32); yield tick(); set(buildLowWall(PLACE.d - 1.3), s * (HX - 0.14), 0.12, Math.PI / 2); set(buildPlanter("flower", 1), s * 1.75, HZ - 1.0, s); yield tick(); }
  set(buildPlanter("bush", 1.05), HX - 0.75, HZ - 1.15, 0.4); set(buildPlanter("bush", 0.95), -HX + 0.75, HZ - 1.15, 2);

  // low lights along the edges; they glow at night and parts/night finds them by itself
  for (const [x, z] of [[-9.45, -3.4], [-9.45, 3.4], [9.45, -2.6], [9.45, 4.0], [-6.2, 7.1], [-3.1, 7.1], [3.1, 7.1], [6.2, 7.1]] as const) set(buildPathLight(), x, z);
  yield tick();

  /* people of the pool */
  yield* each(bodySteps());
  const swimmers: PoolFigure[] = [], looks = [
    { suit: "denim", cap: "terracotta", skin: "light", kind: "trunks", stroke: "free" }, { suit: "rose", cap: "butter", skin: "tan", kind: "onepiece", hair: "ink", stroke: "breast" },
    { suit: "pine", cap: "porcelain", skin: "brown", kind: "trunks", hair: "ink", stroke: "free" }, { suit: "denim", cap: "lilac", skin: "light", kind: "onepiece", hair: "honey", stroke: "breast" }] as const;
  const phase = [0.1, 0.42, 0.68, 0.9], guardCue: GuardCue = { heed: 0, yaw: 0, pitch: 0, wave: 0 }, guard = buildGuardFigure(guardCue), people: Place["people"] = []; yield tick();
  for (const [i, l] of looks.entries()) { const { stroke, ...look } = l, f = buildSwimmer({ ...look, phase: phase[i]! }); yield tick(); f.setStroke(stroke); swimmers.push(f); if (o.people !== false) group.add(f.root); people.push({ kind: "swimmer", at: { name: `lane-${i + 1}`, at: [LANES.x0 + 1, WATER_Y, LANES.z[i]!], facing: Math.PI / 2, pose: "prone", approach: [POOL.x1 + 1.3, LANES.z[i]!] }, does: stroke === "free" ? "自由泳，沿泳道來回" : "蛙泳，沿泳道來回" }); }
  { const s = spots["guard-seat"]!; guard.root.position.set(s.at[0], s.at[1] - 0.4, s.at[2]); guard.root.rotation.y = s.facing; if (o.people !== false) group.add(guard.root); people.push({ kind: "lifeguard", at: s, does: "坐在高椅上看著泳池" }); }

  /* spots in and around the water */
  const deckTop: [number, number] = [STEPS.x - STEPS.r - 0.75, STEPS.z + 0.65], spot = (name: string, at: [number, number, number], facing: number, pose: Anchor["pose"], approach: [number, number] = deckTop) => { spots[name] = { name, at, facing, pose, approach }; };
  const bx = (BENCH.x0 + BENCH.x1) / 2, by = BENCH.y, bz = BENCH.z1 - 0.2;
  spot("pool-tuan", [bx - 0.42, by, bz], 0, "spa"); spot("pool-shu", [bx + 0.42, by, bz], 0, "spa");
  spot("wade-tuan", [-5.0, FLOOR.shallow, 0.9], 0.35, "stand"); spot("wade-shu", [-4.15, FLOOR.shallow, 1.1], -0.45, "stand");
  spot("swim-tuan", [LANES.x0 + 0.9, WATER_Y, LANES.z[4]! - 0.31], Math.PI / 2, "prone"); spot("swim-shu", [LANES.x0 + 0.9, WATER_Y, LANES.z[4]! + 0.29], Math.PI / 2, "prone");
  spot("edge-tuan", [-1.6, 0.04, POOL.z0 - 0.12], 0, "sit", [-1.6, POOL.z0 - 0.75]); spot("edge-shu", [-0.7, 0.04, POOL.z0 - 0.12], 0, "sit", [-0.7, POOL.z0 - 0.75]);
  spot("guard-talk", [7.3, 0, -4.35], Math.atan2(1.25, -1), "stand", [7.3, -4.35]);

  const treadAt = (r: number) => (r > STEPS.r ? 0 : r > STEPS.r - STEPS.ring ? STEPS.treads[0] : r > STEPS.r - STEPS.ring * 2 ? STEPS.treads[1] : r > STEPS.r - STEPS.ring * 3 ? STEPS.treads[2] : FLOOR.shallow);
  const groundAt = (x: number, z: number): number => {
    if (x < STEPS.x) return treadAt(Math.hypot(x - STEPS.x, z - STEPS.z));
    if (x > POOL.x1 || z < POOL.z0 || z > POOL.z1) return 0;
    if (x < FLOOR.slope0) return FLOOR.shallow;
    return FLOOR.shallow + (FLOOR.deep - FLOOR.shallow) * Math.min(1, (x - FLOOR.slope0) / (FLOOR.slope1 - FLOOR.slope0));
  };
  const down: [number, number, number][] = [[deckTop[0], 0, deckTop[1]]]; // one point on each step, beside the handrail
  for (const r of [STEPS.r - 0.18, STEPS.r - 0.54, STEPS.r - 0.9, 0.55]) { const x = STEPS.x - Math.sqrt(r * r - 0.4 * 0.4), z = STEPS.z + 0.4; down.push([x, groundAt(x, z), z]); }
  const ways: PoolPlace["ways"] = {};
  for (const n of ["pool-tuan", "pool-shu"]) { const s = spots[n]!; ways[n] = [...down, [s.at[0], FLOOR.shallow, BENCH.z1 + 0.4]]; }
  for (const n of ["wade-tuan", "wade-shu"]) { const s = spots[n]!; ways[n] = [...down, [s.at[0], FLOOR.shallow, s.at[2]]]; }
  for (const n of ["swim-tuan", "swim-shu"]) { const s = spots[n]!; ways[n] = [...down, [-4.0, FLOOR.shallow, s.at[2]], [LANES.x0 - 0.35, groundAt(LANES.x0 - 0.35, 2), s.at[2]]]; }

  /* obstacles: dry = the pool is closed; wading = only its edges, the deep end and the bench */
  const dry = [...obstacles], e = 0.34, mid = (a: number, b: number) => (a + b) / 2;
  dry.push([mid(POOL.x0, POOL.x1), mid(POOL.z0, POOL.z1), POOL.x1 - POOL.x0 + 0.1, POOL.z1 - POOL.z0 + 0.1], [STEPS.x - 1.02, STEPS.z, 2.04, 3.0], [STEPS.x - 0.6, STEPS.z, 1.2, 3.9]);
  const wading: Rect[] = [...obstacles, [mid(LANES.x0, POOL.x1), mid(POOL.z0, POOL.z1), POOL.x1 - LANES.x0, POOL.z1 - POOL.z0]];
  for (const [za, zb] of [[POOL.z0 - e, POOL.z0], [POOL.z1, POOL.z1 + e]] as const) wading.push([mid(POOL.x0, LANES.x0), mid(za, zb), LANES.x0 - POOL.x0 + 0.1, zb - za]);
  for (const [za, zb] of [[POOL.z0 - e, STEPS.z - STEPS.r], [STEPS.z + STEPS.r, POOL.z1 + e]] as const) wading.push([POOL.x0 - e / 2, mid(za, zb), e, zb - za]);
  wading.push([bx, mid(BENCH.z0, BENCH.z1), BENCH.x1 - BENCH.x0, BENCH.z1 - BENCH.z0], [STEPS.x - 1.45, STEPS.z, 1.5, 0.08]);

  yield* each(melt(fixed));

  /* motion */
  const was = Array.from({ length: 6 }, () => [0, 0, 0]);
  const spray = (i: number, h: [number, number], f: number, x: number, z: number, yaw: number, t: number) => { // hands and feet that hit the water throw drops
    const w = was[i]!; for (const k of [0, 1] as const) { if (h[k] > 0.45 && w[k]! <= 0.45) water.splash(x + Math.sin(yaw) * 0.72 + Math.cos(yaw) * (k ? -0.14 : 0.14), WATER_Y, z + Math.cos(yaw) * 0.72 - Math.sin(yaw) * (k ? -0.14 : 0.14), 4, 0.75); w[k] = h[k]; }
    if (f > 0.35 && t - w[2]! > 0.17) { w[2] = t; water.splash(x - Math.sin(yaw) * 0.66, WATER_Y, z - Math.cos(yaw) * 0.66, 2, 0.55 + 0.35 * f); } if (t < w[2]!) w[2] = t;
  };
  const update = (t: number, night: boolean) => {
    if (o.people !== false) {
      swimmers.forEach((f, i) => {
        const st = looks[i]!.stroke, q = lanePath(t, phase[i]!, LANES.x0, LANES.x1, PACE[st], st), z = LANES.z[i]!;
        f.root.position.set(q.x, WATER_Y, z); f.root.rotation.y = q.yaw; f.update(t, q.turn);
        const sp = f.pose.splash, go = q.turn > 0 ? 0.35 : Math.min(1, q.speedNow / 0.72), free = st === "free";
        water.body(i, q.x, z, q.yaw, go * (free ? 1 : 0.8), Math.max(sp.feet * (free ? 1 : 0.7), free && !q.turn ? 0.55 : 0), q.turn > 0 ? 0.6 : 0.12);
        spray(i, sp.hands, sp.feet, q.x, z, q.yaw, t);
      });
      guard.update(t);
    }
    canopies.forEach((c, i) => c.userData.animate?.(1, t + i * 1.7)); chair.userData.animate?.(0, t);
    house.userData.animate?.(doors, t); shower.userData.animate?.(rain, t);
    water.update(t, night ? 1 : 0);
  };
  let doors = 0, rain = 0;

  return {
    group, size: [PLACE.w, PLACE.d], lieTilt: 0.2, lieLift: -0.01, obstacles: dry, spots, people, wading, groundAt, ways, water, swimmers, guard, guardCue, update,
    targets: [
      { label: "游泳池", toast: "下水游泳：自由泳平趴划水打腿，蛙泳蹬腿滑行，沿泳道直線游", boxes: [[mid(POOL.x0, POOL.x1), -0.2, mid(POOL.z0, POOL.z1), POOL.x1 - POOL.x0, 0.5, POOL.z1 - POOL.z0], [STEPS.x - 0.9, -0.2, STEPS.z, 1.8, 0.5, 3.4]] },
      { label: "救生員", toast: "救生員在崗，安心游泳", boxes: [[8.55, 1.35, -5.35, 1.6, 2.7, 1.6]] },
      { label: "躺椅遮陽傘", toast: "池邊躺椅遮陽傘，曬太陽喝飲料", boxes: [[-2.5, 0.75, -6.0, 2.7, 1.5, 2.4], [2.7, 0.75, -6.0, 2.7, 1.5, 2.4]] },
    ],
    swimPair(who, t, stroke = "free") { const ph = who ? 0.5 : 0, q = lanePath(t, ph, LANES.x0, LANES.x1, PACE[stroke], stroke); return { ...q, y: WATER_Y, z: LANES.z[4]! + (q.dir > 0 ? -0.31 : 0.29) * (1 - 2 * (q.turn ? smooth(0.1, 0.9, q.turn) : 0)), phase: ph }; },
    wet(slot, how, x = 0, z = 0, yaw = 0) { const i = 4 + slot; if (!how) return water.body(i, 0, 0, 0, 0, 0, 0); if (how === "free" || how === "breast") water.body(i, x, z, yaw, how === "free" ? 1 : 0.8, how === "free" ? 0.6 : 0.25, 0.12); else water.body(i, x, z, yaw, 0, 0, how === "sit" ? 0.7 : 1, 0.2); },
    use(what, k) { if (what === "doors") doors = k; else rain = k; },
  };
}
