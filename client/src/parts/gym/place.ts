/* The finished gym. buildPlace() lays everything out; see README.md. Origin = centre of the floor, entrance towards +Z. */
import * as THREE from "three";
import { SIZE, type Anchor, type ColorName, type Piece } from "../shared/kit";
import { buildTreadmill } from "./treadmill";
import { BIKE_FIT, bikeAngle, buildSpinBike, setBikeAngle } from "./spinbike";
import { buildBench, buildDumbbellRack, buildKettlebells, buildPlateTree, takePair } from "./dumbbells";
import { buildExerciseBall, buildInstructorMat, buildMatStand, buildSpeaker, buildYogaMat, buildYogaProps } from "./yoga";
import { buildLobbyBench, buildLockers, buildPlantLow, buildPlantTall, buildTowelShelf, buildWallClock, buildWallSign, buildWaterStation } from "./extras";
import { HALL, SPIN, buildFloor, buildWalls, buildWindow, mirrorFloor } from "./shell";
import { buildMirror, mirrorModeForDevice, type Mirror } from "./mirror";
import { bake, drawTogether } from "./merge";
import { curl, run, spin, yogaLead, yogaSeat, type ArmFit, type BodyTargets, type P3 } from "./motions";

export type GymMove = "run" | "spin" | "curl" | "yoga" | "yoga-lead";
/** the game's own step names (GYM_STEPS in App.tsx) */
export type GymStep = "跑步機" | "瑜伽" | "啞鈴" | "動感單車";
export const GYM_STEP_NAMES: readonly GymStep[] = ["跑步機", "瑜伽", "啞鈴", "動感單車"];
export interface Place {
  group: THREE.Group; size: [number, number]; obstacles: [number, number, number, number][];
  spots: Record<string, Anchor>; people: { kind: string; at: Anchor; does: string }[];
  update?: (t: number, night: boolean) => void;
}
export interface GymPlace extends Place {
  /** What runs and what is taken, changed by whoever leads the people: speed of the belts (1 = 2.1 units a second) and of the cranks by
      their place in the row, the pairs of dumbbells that somebody has in the hands, the tap of the water station. */
  now: { belt: [number, number, number, number]; crank: [number, number, number, number]; taken: Record<"小團" | "小鼠", boolean>; pour: number };
  /** Body targets of a spot or of a visitor ("visitor-0" …) at time t, in the space of its anchor. Bikes follow their own crank. */
  bodyAt(who: string, t: number, fit?: ArmFit): BodyTargets | null;
  /** the machine's own grips and pedals ("pt-hand-l" … as Object3D, they move with it); empty where there are none */
  points(who: string): { handL?: THREE.Object3D; handR?: THREE.Object3D; footL?: THREE.Object3D; footR?: THREE.Object3D };
  /** what each spot does */ moves: Record<string, GymMove>;
  /** tap areas with the game's label and toast text: centre x, z, width, depth, height */
  zones: { label: string; toast: string; box: [number, number, number, number, number] }[];
  mirror: Mirror;
}

type V2 = [number, number];
const turn = (x: number, z: number, ry: number): V2 => [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];

/** Everything at once: about 0.3 s. Better behind a cover or on a phone: steps(). */
export function buildPlace(): GymPlace { if (kept) { const p = kept; kept = null; return p; } const it = layout(); for (;;) { const r = it.next(); if (r.done) return r.value; } }
let kept: GymPlace | null = null;
/** Builds the place in small steps. Call next() once a frame until done; it yields the progress, 0 to 1. The place is the generator's
    return value, and the next buildPlace() hands out the same one without building it again. */
export function* steps(): Generator<number, GymPlace> { const p = yield* layout(); kept = p; return p; }

/** steps in a full build, for the progress only */
const STEPS = 48;
function* layout(): Generator<number, GymPlace> {
  let done = 0; const tick = () => Math.min(0.99, ++done / STEPS);
  const group = new THREE.Group(); group.name = "gym";
  const X = HALL.w / 2, Z = HALL.d / 2;
  const obstacles: [number, number, number, number][] = [], spots: Record<string, Anchor> = {}, moves: Record<string, GymMove> = {}, people: Place["people"] = [];
  const machines = new Map<string, Piece>(); const ticks: ((t: number, night: boolean) => void)[] = [], motionOf = new Map<string, (t: number, fit?: ArmFit) => BodyTargets>();

  const add = <T extends Piece>(p: T, x: number, z: number, ry = 0, y = 0): T => {
    p.position.set(x, y, z); p.rotation.y = ry; group.add(p);
    const [w, d] = p.userData.piece.footprint; if (!w || !d) return p;
    const s = Math.abs(Math.sin(ry)), c = Math.abs(Math.cos(ry));
    if (s < 0.01 || c < 0.01) obstacles.push(s < 0.01 ? [x, z, w, d] : [x, z, d, w]);
    else { const n = Math.ceil(Math.max(w, d) / 0.2), long = d >= w; for (let i = 0; i < n; i++) { const o = ((i + 0.5) / n - 0.5) * Math.max(w, d), [ox, oz] = turn(long ? 0 : o, long ? o : 0, ry), a = long ? w : d, b = Math.max(w, d) / n; obstacles.push([x + ox, z + oz, (long ? a : b) * c + (long ? b : a) * s, (long ? a : b) * s + (long ? b : a) * c]); } }
    return p;
  };
  /** an anchor of a placed piece, in the space of the place */
  const world = (p: Piece, i = 0, approach?: V2): Anchor => {
    const a = p.userData.piece.anchors[i]!, ry = p.rotation.y, [x, z] = turn(a.at[0], a.at[2], ry), q = approach ?? a.approach, [ax, az] = turn(q[0], q[1], ry);
    return { name: a.name, at: [p.position.x + x, p.position.y + a.at[1], p.position.z + z], facing: a.facing + ry, pose: a.pose, approach: [p.position.x + ax, p.position.z + az] };
  };
  const spot = (name: string, a: Anchor, move: GymMove, motion: (t: number, fit?: ArmFit) => BodyTargets) => { spots[name] = { ...a, name }; moves[name] = move; motionOf.set(name, motion); };
  const visitor = (kind: string, a: Anchor, does: GymMove, motion: (t: number, fit?: ArmFit) => BodyTargets) => { const id = `visitor-${people.length}`; people.push({ kind, at: { ...a, name: id }, does }); moves[id] = does; motionOf.set(id, motion); };
  const now: GymPlace["now"] = { belt: [1, 1, 0, 0], crank: [1, 0, 0, 1], taken: { "小團": false, "小鼠": false }, pour: 0 };
  /** machines that run smoothly up and down */
  const machine = (p: Piece, goal: () => number) => { let k = goal(), last = NaN; ticks.push((t) => { const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t; k += Math.max(-dt * 1.2, Math.min(dt * 1.2, goal() - k)); p.userData.animate?.(k, t); }); };

  /* ---- building ---- */
  group.add(buildFloor()); yield tick(); const walls = buildWalls(); group.add(walls); yield tick();
  const win = add(buildWindow(2.5, 1.0), -5.0, -Z, 0, 0.92), dayView = win.getObjectByName("mv-day")!, nightView = [win, walls].map((o) => o.getObjectByName("mv-night")!);
  ticks.push((_, n) => { dayView.visible = !n; for (const o of nightView) o.visible = n; }); yield tick();

  /* ---- 跑步機: four treadmills, the runners look out of the glass on the left ---- */
  const west = -Math.PI / 2, tz = [-5.35, -3.8, -2.25, -0.7], tc: ColorName[] = ["apricot", "denim", "apricot", "denim"];
  const mills: Piece[] = []; for (const [i, z] of tz.entries()) { mills.push(add(buildTreadmill(tc[i]!), -5.25, z, west)); yield tick(); }
  [0, 1].forEach((i) => { const ph = i * 2.1; machine(mills[i]!, () => now.belt[i]!); visitor(i ? "member-f" : "member-m", world(mills[i]!), "run", (t) => run(t, ph)); });
  ([["小鼠", 2], ["小團", 3]] as const).forEach(([who, i]) => { machine(mills[i]!, () => now.belt[i]!); spot(`跑步機-${who}`, world(mills[i]!), "run", (t) => run(t, i)); });

  /* ---- 動感單車: four bikes side by side, turned towards the room ---- */
  const br = SPIN.ry, bc: ColorName[] = ["sage", "denim", "rose", "denim"];
  const bikes: Piece[] = []; for (const [i, c] of bc.entries()) { const [dx, dz] = turn((i - 1.5) * SPIN.pitch, 0, br); bikes.push(add(buildSpinBike(c), SPIN.x + dx, SPIN.z + dz, br)); yield tick(); }
  // the anchor is the top of the saddle, so the body's targets move there too
  const seat = (b: Piece) => (b.userData as unknown as { seat: [number, number, number] }).seat, low = (p: P3, o: P3): P3 => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const ride = (b: Piece) => () => { const q = spin(bikeAngle(b), BIKE_FIT), o = seat(b); return { ...q, hip: low(q.hip, o), hands: q.hands.map((h) => low(h, o)) as [P3, P3], feet: q.feet.map((f) => ({ ...f, at: low(f.at, o) })) as BodyTargets["feet"] }; };
  const saddle = (b: Piece): Anchor => { const a = world(b, 0, [0.72, -0.1]), o = seat(b), [x, z] = turn(o[0], o[2], b.rotation.y); return { ...a, at: [b.position.x + x, o[1], b.position.z + z] }; };
  bikes.forEach((b, i) => setBikeAngle(b, i * 1.8)); machines.set("visitor-2", bikes[0]!); machines.set("visitor-3", bikes[3]!); machines.set("動感單車-小團", bikes[1]!); machines.set("動感單車-小鼠", bikes[2]!);
  // visitors take the outer bikes, 小團 and 小鼠 ride next to each other in the middle
  [0, 3].forEach((i) => { machine(bikes[i]!, () => now.crank[i]!); visitor(i ? "member-m" : "member-f", saddle(bikes[i]!), "spin", ride(bikes[i]!)); });
  ([["小團", 1], ["小鼠", 2]] as const).forEach(([who, i]) => { machine(bikes[i]!, () => now.crank[i]!); spot(`動感單車-${who}`, saddle(bikes[i]!), "spin", ride(bikes[i]!)); });

  /* ---- 啞鈴區: rack at the mirror ---- */
  const mirror = buildMirror({ w: 6.4, h: 1.72, panes: 4, y: 0.24 }); mirror.piece.position.set(3.2, 0, -Z); group.add(mirror.piece);
  yield tick(); const rack = add(buildDumbbellRack(), 1.5, -5.95); yield tick(); const kettle = add(buildKettlebells(), 3.85, -6.08), plates = add(buildPlateTree(), 5.0, -6.0); yield tick();
  const benchA = add(buildBench("apricot"), 5.55, -4.0, -0.5), benchB = add(buildBench("denim"), 4.05, -3.45, -0.25); yield tick();
  takePair(rack, 4, true); // the visitor has them
  spot("啞鈴-小團", world(rack, 0), "curl", (t) => curl(t)); spot("啞鈴-小鼠", world(rack, 1), "curl", (t) => curl(t, 1.7));
  ticks.push(() => { takePair(rack, 3, now.taken["小團"]); takePair(rack, 1, now.taken["小鼠"]); });
  visitor("member-m", { name: "", at: [3.85, 0, -4.95], facing: 0.15, pose: "stand", approach: [3.2, -4.7] }, "curl", (t) => curl(t, 0.6));

  /* ---- 瑜伽區: four members, two free mats in front, the instructor facing them ---- */
  const yx = 3.5, back = ["lilac", "rose", "sage", "sky"] as const;
  back.forEach((c, i) => { const m = add(buildYogaMat(c), yx + (i - 1.5) * 1.34, 1.2); visitor(i % 2 ? "member-m" : "member-f", world(m), "yoga", (t, fit) => yogaSeat(t - i * 0.12, 0, fit)); });
  ([["小鼠", "blush", -0.67], ["小團", "denim", 0.67]] as const).forEach(([who, c, dx], i) => { const m = add(buildYogaMat(c), yx + dx, 3.3); spot(`瑜伽-${who}`, world(m, 0, [dx < 0 ? -0.62 : 0.62, 0.1]), "yoga", (t, fit) => yogaSeat(t - 0.3 - i * 0.15, 0, fit)); });
  yield tick(); const lm = add(buildInstructorMat(), yx, 5.3, Math.PI); visitor("instructor", world(lm), "yoga-lead", (t, fit) => yogaLead(t, fit));
  add(buildExerciseBall("rose"), 6.0, 3.2, 0.4); add(buildExerciseBall("sky"), 6.05, 4.05, -0.5); yield tick();
  add(buildMatStand(), 6.0, 5.6); yield tick(); const box = add(buildSpeaker(), 0.98, 0.3, 0.55); ticks.push((t) => box.userData.animate?.(1, t)); add(buildYogaProps(), 1.35, 5.3, Math.PI / 2);

  /* ---- around: changing, water, towels, plants ---- */
  yield tick(); add(buildLockers(), -2.55, -6.1); const water = add(buildWaterStation(), 0.02, -6.1); machine(water, () => now.pour); yield tick();
  add(buildTowelShelf(), X - 0.28, -1.7, west); yield tick(); add(buildLobbyBench(), X - 0.3, -0.35, west); yield tick();
  add(buildPlantTall(), 6.15, -5.95); yield tick(); add(buildPlantLow(), -6.15, 0.75); yield tick(); add(buildPlantTall(), -2.5, 5.95); 
  yield tick(); const sign = buildWallSign(); sign.scale.setScalar(0.86); add(sign, -2.55, -Z, 0, 1.33); const clock = add(buildWallClock(), -1.0, -Z, 0, 1.5); ticks.push((t) => clock.userData.animate?.(1, t));
  spots["入口"] = { name: "入口", at: [HALL.doorX, 0, Z - 0.6], facing: Math.PI, pose: "stand", approach: [HALL.doorX, Z - 0.6] };
  spots["飲水機"] = { ...world(water), name: "飲水機" };

  // people are in the way too
  for (const p of people) if (p.does === "yoga" || p.does === "yoga-lead" || p.does === "curl") obstacles.push([p.at.at[0], p.at.at[2], p.does === "yoga" ? 0.7 : 0.8, p.does === "yoga" ? 0.7 : 0.6]);
  // walls, with the entrance left open
  const T = HALL.wall, dl = HALL.doorX - HALL.doorW / 2, dr = HALL.doorX + HALL.doorW / 2;
  obstacles.push([0, -Z - T / 2, HALL.w, T], [-X - T / 2, 0, T, HALL.d], [X + T / 2, 0, T, HALL.d], [(-X + dl) / 2, Z + T / 2, dl + X, T], [(X + dr) / 2, Z + T / 2, X - dr, T]);

  yield tick(); group.updateMatrixWorld(true);
  for (const _ of mirror.fixedSteps([mirrorFloor(), rack, kettle, plates, benchA, benchB])) yield tick();
  mirror.setMode(mirrorModeForDevice());
  for (const i of [0, 2]) rack.getObjectByName(`mv-pair-${i}`)!.name = `pair-${i}`; // these stay on the rack: merge them too
  for (const _ of bake(group)) yield tick();
  const draw = [drawTogether(group, bikes), drawTogether(group, mills)]; ticks.push(() => { for (const f of draw) f(); });
  const place: GymPlace = {
    group, size: [HALL.w, HALL.d], obstacles, spots, people, moves, mirror,
    zones: [
      { label: "跑步機", toast: "跑步機跑起來，出汗燃脂", box: [-5.25, -3.0, 2.0, 5.6, 1.5] }, { label: "動感單車", toast: "動感單車踩起來，節奏感十足", box: [SPIN.x, SPIN.z, 3.8, 5.0, 1.4] },
      { label: "啞鈴區", toast: "舉啞鈴練肌肉，身形越來越 fit", box: [2.95, -4.8, 6.4, 3.0, 1.3] }, { label: "瑜伽區", toast: "瑜伽拉伸，呼吸放鬆", box: [3.5, 3.1, 5.6, 6.0, 1.2] },
    ],
    now,
    bodyAt(who, t, fit) { return motionOf.get(who)?.(t, fit) ?? null; },
    points(who) { const m = machines.get(who); if (!m) return {}; const f = (n: string) => m.getObjectByName(n); return { handL: f("pt-hand-l"), handR: f("pt-hand-r"), footL: f("pt-foot-l"), footR: f("pt-foot-r") }; },
    update(t, night) { for (const f of ticks) f(t, night); },
  };
  place.update!(0, false); yield 1;
  return place;
}
export const WALL_CUT = SIZE.wallCutH;
