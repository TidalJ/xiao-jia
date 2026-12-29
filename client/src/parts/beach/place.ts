/* The travel spot: a beach with a lighthouse. buildPlace() lays out every piece, gives the spots and the solid areas. */
import * as THREE from "three";
import { mat, type Anchor, type Piece, type PoseName } from "../shared/kit";
import { bakeSteps } from "./bake";
import { cloudSteps } from "./clouds";
import { coastSteps, groundY, shore, shorePoint, HEAD, SEA_ROCKS, SAND, SUNSET_DIR, WATER_Y, W, D } from "./sea";
import { buildBeachGrass, buildPalm, buildYoungPalm, updatePalms } from "./palms";
import { lighthouseSteps, buildRocks } from "./lighthouse";
import { buildEntranceGate, buildSignpost, stallSteps, buildSurfRack } from "./stall";
import { buildBeachBall, buildCooler, buildLounger, buildParasol, buildSandcastle, buildSideTable, buildSwimRing, buildTowelSpot } from "./gear";
import { buildBoardwalk, buildCamera, buildLanternPost, photoSpotSteps, buildStringLights, PHOTO_OBSTACLES } from "./photo";
import { buildCampfire, CAMPFIRE_OBSTACLES } from "./campfire";
import { buildHandy, buildWoodPile, WOOD, type Handy } from "./handy";
import { buildBuoy, buildCrab, buildDolphin, buildGull, buildGullStanding, buildSailboat, buildShells, buildSplash, dolphinJump, gullPath, type GullPose, type JumpPose } from "./life";

type Rect = [x: number, z: number, w: number, d: number];
export interface Place {
  group: THREE.Group; size: [number, number]; obstacles: Rect[]; spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[]; update?: (t: number, night: boolean) => void;
}
/** Extras of the beach. The game can do without them. */
export interface BeachPlace extends Place {
  /** height of the ground under a point: 0 on dry sand, 0.045 on planks, down to -0.2 at the water */ heightAt: (x: number, z: number) => number;
  /** what can be picked up, in the place's own axes */ handy: Handy; /** the sailboat, on the move */ boat: THREE.Object3D;
  /** a stroll along the waterline, there and back */ stroll: [number, number][];
  /** set x, z, radius to give somebody standing in the sea a foam ring; the swimmer: (-4.75, -2.15, 0.2) */ foamAt: THREE.Vector3;
  /** the photographer's flash: 0..1 */ flash: (k: number) => void;
  /** light that suits the place; the game owns the lights */ light: Record<"day" | "night", { sun: string; sunPower: number; sunFrom: [number, number, number]; sky: string; ground: string; hemi: number; background: string }>;
}

const INK = PHOTO_OBSTACLES;
const PATH: [number, number][] = [[2.6, 10], [2.7, 7.4], [2.1, 4.8], [1.0, 2.8], [0.4, 1.45]];
const DECK: [number, number, number] = [0.4, 0.2, 1.3];
/** heading that looks out to sea from the open beach */
const SEAWARD = Math.PI + 0.47;

/** Builds the whole beach at once. */
export function buildPlace(): BeachPlace { const g = steps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }

const STEPS = 85;
/** Builds the beach in short steps and says how far it is (0 to 1). The value of the last `next()` is the place:
    `const g = steps(); let r = g.next(); while (!r.done) { await nextFrame(); r = g.next(); } const beach = r.value;` */
export function* steps(): Generator<number, BeachPlace> {
  let done = 0; const tick = () => Math.min(0.99, ++done / STEPS);
  function* run<T>(g: Generator<void, T>): Generator<number, T> { for (;;) { const r = g.next(); if (r.done) return r.value; yield tick(); } }
  const group = new THREE.Group(); group.name = "beach";
  const obstacles: Rect[] = [], spots: Record<string, Anchor> = {}, live: ((k: number, t: number) => void)[] = [];
  const turn = (x: number, z: number, r: number): [number, number] => [x * Math.cos(r) + z * Math.sin(r), -x * Math.sin(r) + z * Math.cos(r)];

  /** solid area of a turned rectangle, as a few axis-aligned strips */
  const solid = (x: number, z: number, w: number, d: number, r: number) => {
    if (w <= 0 || d <= 0) return;
    const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => { const [p, q] = turn(a!, b!, r); return [x + p, z + q] as const; });
    if (Math.abs(Math.sin(2 * r)) < 0.02 || Math.max(w, d) < 0.8) { const xs = c.map((q) => q[0]), zs = c.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); obstacles.push([(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0]); return; }
    const z0 = Math.min(...c.map((q) => q[1])), z1 = Math.max(...c.map((q) => q[1])), n = Math.max(2, Math.ceil((z1 - z0) / 0.17));
    for (let i = 0; i < n; i++) {
      const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n; let lo = 1e9, hi = -1e9;
      for (let k = 0; k < 4; k++) { const [px, pz] = c[k]!, [qx, qz] = c[(k + 1) % 4]!; for (const h of [a, b]) if ((pz - h) * (qz - h) <= 0 && pz !== qz) { const v = px + ((qx - px) * (h - pz)) / (qz - pz); lo = Math.min(lo, v); hi = Math.max(hi, v); } if (pz >= a && pz <= b) { lo = Math.min(lo, px); hi = Math.max(hi, px); } }
      if (hi > lo) obstacles.push([(lo + hi) / 2, (a + b) / 2, hi - lo, b - a]);
    }
  };
  const move = (a: Anchor, x: number, y: number, z: number, r: number, name = a.name): Anchor => {
    const [p, q] = turn(a.at[0], a.at[2], r), [m, n] = turn(a.approach[0], a.approach[1], r); let f = a.facing + r; f = Math.atan2(Math.sin(f), Math.cos(f));
    return { name, at: [x + p, y + a.at[1], z + q], facing: f, pose: a.pose, approach: [x + m, z + n] };
  };
  interface Put { r?: number; y?: number; solid?: boolean | Rect[]; tag?: Record<string, string>; anim?: boolean }
  const add = (p: Piece, x: number, z: number, o: Put = {}): Record<string, Anchor> => {
    const { r = 0, y = groundY(x, z), tag, anim = true } = o, i = p.userData.piece, got: Record<string, Anchor> = {};
    p.position.set(x, y, z); p.rotation.y = r; group.add(p);
    if (Array.isArray(o.solid)) for (const [a, b, w, d] of o.solid) { const [m, n] = turn(a, b, r); solid(x + m, z + n, w, d, r); }
    else if (o.solid !== false) solid(x, z, i.footprint[0], i.footprint[1], r);
    for (const a of i.anchors) { const n = tag ? tag[a.name] : a.name, m = move(a, x, y, z, r, n ?? a.name); got[a.name] = m; if (n) spots[n] = m; }
    const f = p.userData.animate; if (f && anim) live.push(f);
    return got;
  };

  const coast = yield* run(coastSteps()); group.add(coast.group); yield tick();
  const clouds = yield* run(cloudSteps([[-6.3, 4.9, -7.2, 1.25, 0], [-1.2, 5.7, -9.2, 1.0, 1], [2.3, 4.6, -9.6, 0.8, 0]])); group.add(clouds.group);

  yield tick();

  /* landmark */
  add(yield* run(lighthouseSteps()), 5.7, -6.55, { y: 0, tag: { visit: "lighthouse" } });
  SEA_ROCKS.forEach(([x, z, r], i) => add(buildRocks({ seed: i + 2, count: i === 1 ? 2 : 3, r: r * 0.95 }), x, z, { y: WATER_Y, r: i * 1.3, solid: false }));

  yield tick();
  /* photo */
  add(yield* run(photoSpotSteps()), DECK[0], DECK[1], { y: 0, solid: INK });
  yield tick();
  const cam = buildCamera(), camAt = add(cam, -1.15, 3.05, { r: -0.5, anim: false, tag: {} });
  yield tick();
  add(buildBoardwalk({ path: PATH }), 0, 0, { y: 0 });

  yield tick();
  /* stall and entrance */
  const keeper = add(yield* run(stallSteps()), 6.1, 3.35, { r: -0.92, y: 0, tag: { "customer-left": "stall-tuan", "customer-right": "stall-shu" } }).keeper!;
  yield tick();
  add(buildEntranceGate(), 2.6, 9.25, { y: 0, tag: {}, solid: [[-1.03, 0, 0.26, 0.26], [1.03, 0, 0.26, 0.26]] });
  yield tick();
  add(buildSignpost(), 4.45, 7.9, { r: -0.15, tag: {} });
  yield tick();
  add(buildSurfRack(), 6.55, 6.95, { r: -0.35, tag: { look: "surfboards" } });

  yield tick();
  /* the couple's towels: they look along the bay, so the camera sees them from the side and not from behind the parasol */
  add(buildTowelSpot({ shade: "left" }), -3.6, 2.6, { r: -1.92, solid: [[0, 0.52, 1.75, 1.7], [-1.42, -0.23, 0.3, 0.3], [1.12, 0.02, 0.5, 0.42]], y: 0, tag: { "sit-tuan": "towel-tuan", "sit-shu": "towel-shu", "lie-tuan": "sunbathe-tuan", "lie-shu": "sunbathe-shu" } });

  yield tick();
  /* loungers near the lighthouse: one free, one taken */
  const LR = -2.05, L: [number, number] = [4.7, -1.55], side = turn(1, 0, LR), back = turn(0, -1, LR), at = (a: number, b: number): [number, number] => [L[0] + side[0] * a + back[0] * b, L[1] + side[1] * a + back[1] * b];
  add(buildLounger({ color: "butter" }), ...at(0.86, 0), { r: LR, y: 0, tag: { lie: "lounger", sit: "lounger-sit" } });
  yield tick();
  const guest = add(buildLounger({ color: "butter" }), ...at(-0.86, 0), { r: LR, y: 0, tag: {} });
  yield tick();
  add(buildSideTable(), ...at(0, 0.35), { r: 0.6, y: 0 });
  add(buildParasol({ a: "butter", b: "cream", tilt: 0.16 }), ...at(-1.72, 0.62), { r: LR + 0.35, y: 0 });

  yield tick();
  /* campfire */
  const fire = add(buildCampfire(), -4.7, 7.05, { y: 0, solid: CAMPFIRE_OBSTACLES, tag: { "fire-tuan": "campfire-tuan", "fire-shu": "campfire-shu" } });
  yield tick();
  add(buildCooler(), -2.2, 6.1, { r: 0.35, y: 0 });

  yield tick();
  /* play */
  add(buildSandcastle(), -6.95, 3.95, { r: 0.25, solid: [[0.08, 0, 1.3, 1.3], [-0.64, 0.36, 0.22, 0.22]], tag: { build: "sandcastle" } });
  yield tick();
  add(buildBeachBall(), -5.35, 4.95);

  yield tick();
  /* plants */
  const palm = (x: number, z: number, h: number, lean: number, r: number, seed: number) => add(buildPalm({ h, lean, seed }), x, z, { r, solid: [[0, 0, 0.42, 0.42]] });
  palm(8.0, 5.35, 4.1, 1.3, Math.PI - 0.25, 1); yield tick(); palm(8.15, -0.35, 3.3, 0.9, 2.2, 2); yield tick(); palm(-8.25, 6.75, 3.7, 0.9, 2.6, 3); yield tick(); palm(-7.35, 8.75, 2.7, 0.5, -0.9, 4); yield tick(); palm(8.25, 0.95, 2.6, 0.5, 0.6, 5);
  yield tick();
  add(buildYoungPalm({ seed: 2 }), 7.7, 8.35, { solid: [[0, 0, 0.5, 0.5]] }); add(buildYoungPalm({ seed: 5 }), -8.35, 5.0, { solid: [[0, 0, 0.5, 0.5]] });
  let n = 0; for (const [x, z, s, f] of [[8.35, 2.6, 1, 0], [8.45, 6.7, 2, 3], [7.0, 9.1, 3, 0], [6.35, 8.75, 4, 3], [8.45, -2.1, 5, 3], [-8.4, 8.0, 6, 0], [-7.2, 9.2, 7, 3], [-4.9, 9.35, 8, 0], [-8.5, 7.7, 9, 3], [7.75, -4.35, 10, 0], [7.95, -5.2, 11, 3], [3.55, -5.55, 12, 0]] as const) { if (n++ % 3 === 0) yield tick(); add(buildBeachGrass({ seed: s, flowers: f }), x, z, { solid: false, r: s }); }
  for (const [x, z, s] of [[-7.9, 2.75, 1], [-1.75, -0.35, 2], [2.75, -2.75, 3], [-0.6, 5.2, 4]] as const) { yield tick(); add(buildShells({ seed: s }), x, z, { r: s * 1.7 }); }

  yield tick();
  /* lamps */
  add(buildLanternPost(), 0.55, 5.15, { r: Math.PI, y: 0 }); add(buildLanternPost(), 3.35, 4.35, { r: 0.2, y: 0 }); add(buildLanternPost(), -0.95, 1.75, { r: Math.PI + 0.4, y: 0 }); add(buildLanternPost(), 4.1, -4.35, { r: Math.PI, y: 0 });
  add(buildStringLights({ from: [3.62, 2.62, 9.25], to: [7.05, 3.3, 5.6], sag: 0.55, n: 11 }), 0, 0, { y: 0 });

  yield tick();
  /* footprints of two people along the wet sand */
  group.add(footprints());

  /* out at sea */
  const boat = buildSailboat(), ring = buildSwimRing(); yield tick(); const buoy = buildBuoy(), dolphin = buildDolphin(); yield tick(); const splash = buildSplash(), crab = buildCrab(); yield tick();
  add(boat, -0.6, -7.0, { y: WATER_Y, solid: false }); add(ring, -3.7, -1.9, { y: WATER_Y, r: 0.5, solid: false }); add(buoy, -7.4, -3.2, { y: WATER_Y, solid: false });
  add(dolphin, 0, 0, { solid: false }); add(splash, 0, 0, { solid: false, anim: false }); splash.scale.setScalar(0.72); splash.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) o.visible = false; }); // the water draws its own ring add(crab, 0, 0, { solid: false, anim: false });
  yield tick();
  const gulls = [buildGull(), buildGull(), buildGull()]; gulls.forEach((g) => add(g, 0, 0, { solid: false, anim: false }));
  yield tick();
  add(buildGullStanding(), 2.2, -6.95, { y: WATER_Y + 0.42, r: -0.6, solid: false });

  yield tick();
  /* standing by the sea and walking along it */
  const stand = (name: string, x: number, z: number, facing: number, y = groundY(x, z)): void => { spots[name] = { name, at: [x, y, z], facing, pose: "stand", approach: [x, z] }; };
  const seaA = shorePoint(-1.75, -1.0), seaB = shorePoint(-1.1, -1.0); stand("sea-tuan", ...seaA, SEAWARD); stand("sea-shu", ...seaB, SEAWARD);
  const stroll = [-7.6, -6.4, -5.2, -4.0, -2.8, -1.6, -0.4, 0.8, 1.9, 2.7].map((x) => shorePoint(x, -0.72));
  stroll.forEach(([x, z], i) => { const [a, b] = stroll[Math.min(i + 1, stroll.length - 1)]!, [c, d] = stroll[Math.max(i - 1, 0)]!; stand(`shore-${i + 1}`, x, z, Math.atan2(a - c, b - d)); });
  stand("entrance-tuan", 2.3, 8.4, Math.PI, 0.045); stand("entrance-shu", 2.95, 8.4, Math.PI, 0.045);
  // the game's own outing step: both stand in front of the sea and take the travel photo
  spots["travel-tuan"] = { ...spots["photo-tuan"]!, name: "travel-tuan" }; spots["travel-shu"] = { ...spots["photo-shu"]!, name: "travel-shu" };

  const at3 = (name: string, x: number, y: number, z: number, facing: number, pose: PoseName): Anchor => ({ name, at: [x, y, z], facing, pose, approach: [x, z] });
  // `kind` is a name that buildExtra() in parts/characters knows
  const kid = move({ name: "castle-child", at: [0.1, 0, 0.98], facing: Math.PI, pose: "crouch" as PoseName, approach: [0.1, 1.25] }, -6.95, 0, 3.95, 0.25);
  const people: Place["people"] = [
    { kind: "cashier", at: keeper, does: "sells coconuts and souvenirs at the stall, waves now and then" },
    { kind: "beachVisitor", at: camAt.photographer!, does: "takes the couple's photo; flash(k) fires the camera" },
    { kind: "beachVisitor", at: { ...guest.lie!, name: "guest-lounger", approach: at(-0.86 - 0.78, -0.3) }, does: "sunbathes on the second lounger" },
    { kind: "beachVisitor", at: { ...fire.guest!, name: "guest-campfire" }, does: "sits at the campfire in the evening" },
    { kind: "child", at: kid, does: "builds the sandcastle" },
    { kind: "swimmer", at: at3("swimmer", -4.75, WATER_Y, -2.15, 0.9, "stand"), does: "treads water next to the swim ring: setPose(\"swim\", { stroke: \"tread\" }), y = water surface" },
  ];
  for (const a of [camAt.photographer!, kid]) solid(a.at[0], a.at[2], 0.34, 0.34, 0);

  /* what goes from hand to hand; everything in the place's axes */
  const stallAt = (x: number, z: number): [number, number] => { const [a, b] = turn(x, z, -0.92); return [6.1 + a, 3.35 + b]; };
  const loose = buildHandy(), lay = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0, rx = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, 0, "YXZ"); group.add(o); };
  const [c1x, c1z] = stallAt(0.34, 0.05), [c2x, c2z] = stallAt(0.66, 0.02);
  lay(loose.coco1, c1x, 0.78, c1z, -0.6); lay(loose.coco2, c2x, 0.78, c2z, 0.8);
  const pile = buildWoodPile(); pile.position.set(WOOD[0], 0, WOOD[1]); group.add(pile); solid(...WOOD, 0);
  lay(loose.log, WOOD[0], 0.207, WOOD[1], 0.03); lay(loose.shell, -0.93, groundY(-0.93, -1.74) + 0.012, -1.74, 0.7); lay(loose.cream, -4.03, 0.2, 3.72);
  lay(loose.stick1, -5.52, 0.12, 5.98, 0.5, -1.4); lay(loose.stick2, -4.1, 0.12, 6.0, -0.4, -1.4);
  lay(loose.spray, 0, -3, 0);
  const bucket = group.getObjectByName("mv-pail") as THREE.Group, spade = group.getObjectByName("mv-spade") as THREE.Group; group.updateMatrixWorld(true); group.attach(bucket); group.attach(spade);
  lay(loose.tower, 0, -3, 0);
  const handy: Handy = { ...loose, pail: bucket, spade };

  yield* run(bakeSteps(group, { recolour: { "sand|matte": SAND }, tile: 9 })); yield tick();

  /* ---- movement ---- */
  let k = -1, last = 0; const gp: GullPose = { pos: [0, 0, 0], heading: 0, bank: 0 }, jp: JumpPose = { visible: false, pos: [0, 0, 0], pitch: 0, splash: 0, heading: 0, splashPos: [0, 0, 0] };
  const crabA = shorePoint(-7.7, -1.35), crabB = shorePoint(-5.6, -1.35), crabDir = Math.atan2(crabB[0] - crabA[0], crabB[1] - crabA[1]);
  dolphin.rotation.order = "YXZ"; gulls.forEach((g) => { g.rotation.order = "YXZ"; });
  const update = (t: number, night: boolean) => {
    const target = night ? 1 : 0, dt = Math.min(0.1, Math.max(0, t - last)); last = t;
    k = k < 0 ? target : k + Math.sign(target - k) * Math.min(Math.abs(target - k), dt / 1.6);
    coast.update(t, k); clouds.update(t, k); updatePalms(t);
    for (const f of live) f(k, t);
    boat.position.x = -0.6 + Math.sin(t * 0.05) * 1.5; boat.position.z = -7.0 + Math.sin(t * 0.1) * 0.35; boat.rotation.y = -Math.PI / 2 + 0.5 + Math.sin(t * 0.05 + 1.2) * 0.35;
    ring.position.x = -3.7 + Math.sin(t * 0.11) * 0.25;
    gulls.forEach((g, i) => { gullPath(t, i, gp); g.position.set(gp.pos[0], gp.pos[1], gp.pos[2]); g.rotation.set(0, gp.heading, gp.bank); g.userData.animate?.(0.5 + 0.5 * Math.sin(t * 0.3 + i * 2), t + i * 0.7); });
    dolphinJump(t, jp); dolphin.visible = jp.visible;
    if (jp.visible) { dolphin.position.set(jp.pos[0], jp.pos[1], jp.pos[2]); dolphin.rotation.set(jp.pitch, jp.heading, 0); }
    splash.position.set(jp.splashPos[0], jp.splashPos[1], jp.splashPos[2]); splash.userData.animate?.(jp.splash, t); coast.floats[4]!.set(jp.splashPos[0], jp.splash > 0 && jp.splash < 1 ? jp.splashPos[2] : 99, 0.15 + jp.splash * 0.75);
    coast.floats[0]!.set(boat.position.x, boat.position.z, 0.5); coast.floats[1]!.set(ring.position.x, ring.position.z, 0.5); coast.floats[2]!.set(buoy.position.x, buoy.position.z, 0.32); 
    // the crab trots sideways, stops, trots back
    const c = (t * 0.09) % 2, leg = c < 1 ? c : 2 - c, walk = Math.min(1, Math.max(0, (leg - 0.2) / 0.6)), going = leg > 0.2 && leg < 0.8 ? 1 : 0, e = walk * walk * (3 - 2 * walk);
    const cx = crabA[0] + (crabB[0] - crabA[0]) * e, cz = crabA[1] + (crabB[1] - crabA[1]) * e; crab.position.set(cx, groundY(cx, cz), cz); crab.rotation.y = crabDir - Math.PI / 2; crab.userData.animate?.(going, t);
  };
  update(0, false); k = -1;

  const onPlanks = (x: number, z: number) => Math.hypot(x - DECK[0], z - DECK[1]) < DECK[2] ? 0.06 : PATH.some((p, i) => { const q = PATH[i + 1]; if (!q) return false; const dx = q[0] - p[0], dz = q[1] - p[1], s = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * s, z - p[1] - dz * s) < 0.75; }) ? 0.045 : 0;
  // the lighthouse stands on rock and the water is not for walking
  obstacles.push(...seaRects());
  return {
    group, size: [W, D], obstacles, spots, people, update,
    heightAt: (x, z) => onPlanks(x, z) || groundY(x, z), handy, boat, stroll, foamAt: coast.floats[3]!, flash: (v) => cam.userData.animate?.(v, last),
    light: {
      day: { sun: "#fff0d6", sunPower: 2.1, sunFrom: [9, 17, 11], sky: "#fff6ea", ground: "#cbb396", hemi: 0.7, background: "#efe4d2" },
      night: { sun: "#ffb48a", sunPower: 1.5, sunFrom: [SUNSET_DIR.x * 24, 11, SUNSET_DIR.z * 18], sky: "#e7b9c4", ground: "#8a7a96", hemi: 0.75, background: "#3a3650" },
    },
  };
}

/** The sea as solid strips, so nobody walks into it (0.1 past the mean waterline is still allowed). */
function seaRects(): Rect[] {
  const out: Rect[] = [], step = 0.5;
  for (let x = -W / 2; x < W / 2; x += step) {
    let from = -D / 2, on = shore(x + step / 2, -D / 2) > 0.1;
    for (let z = -D / 2; z <= D / 2 + 0.01; z += 0.1) { const now = z < D / 2 && shore(x + step / 2, z) > 0.1; if (now && !on) from = z; if (!now && on) out.push([x + step / 2, (from + z) / 2, step, z - from]); on = now; }
  }
  return out;
}

/** Two pairs of bare feet along the damp sand, from the photo deck to the left. */
function footprints(): THREE.Mesh {
  const pos: number[] = [], idx: number[] = [];
  const oval = (x: number, z: number, h: number, rx: number, rz: number) => { const b = pos.length / 3, n = 9; pos.push(x, groundY(x, z) + 0.007, z); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * rz, px = x + u * Math.cos(h) + v * Math.sin(h), pz = z - u * Math.sin(h) + v * Math.cos(h); pos.push(px, groundY(px, pz) + 0.007, pz); } for (let i = 0; i < n; i++) idx.push(b, b + 1 + ((i + 1) % n), b + 1 + i); };
  for (const [off, start, side] of [[-1.12, 0, 0], [-1.42, 0.2, 1]] as const) for (let i = 0; i < 17; i++) {
    const x = -0.7 - start - i * 0.33, [px, pz] = shorePoint(x, off), [qx, qz] = shorePoint(x - 0.1, off), h = Math.atan2(qx - px, qz - pz), s = (i + side) % 2 ? 0.075 : -0.075;
    const cx = px + Math.cos(h) * s, cz = pz - Math.sin(h) * s; oval(cx + Math.sin(h) * 0.045, cz + Math.cos(h) * 0.045, h, 0.05, 0.062); oval(cx - Math.sin(h) * 0.05, cz - Math.cos(h) * 0.05, h, 0.036, 0.042);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = mat("honey", "matte").clone(); m.transparent = true; m.opacity = 0.42; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.name = "footprints";
  const mesh = new THREE.Mesh(g, m); mesh.name = "mv-footprints"; mesh.receiveShadow = true; return mesh;
}
export { HEAD };
