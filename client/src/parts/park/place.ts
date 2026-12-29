/* The park, laid out: lawn, paths, open-air cinema, swing, slide, seesaw, big tree with a bench, snack cart.
   Origin at the centre of the ground, entrance towards +Z, camera from +Z and above. Everything people walk on is at y = 0. */
import * as THREE from "three";
import { SIZE, type Anchor, type Piece } from "../shared/kit";
import { atOnce, type Mounts, type Place } from "./types";
import { disc, flagstones, growLawn, pavement, pavementSteps, rrect, trail, union, type Field } from "./ground";
import { buildBench, buildCinemaSeats, buildDeckChair } from "./seats";
import { growProjector, growScreen } from "./screen";
import { growSnackCart } from "./cart";
import { growSwing } from "./swing";
import { buildSeesaw } from "./seesaw";
import { buildSlide } from "./slide";
import { buildGate, buildLamp, buildLightPole, stringLights, WARM } from "./decor";
import { buildBush, buildFlowerBed, buildHedge, daisies, grassTufts, growBigTree, growTree } from "./nature";
import { glowSprites, joinNow, joinParts, joinPlants, swayTime, type Glow } from "./merge";
import { fallingPetals, fireflies } from "../effects/effects";

type V3 = [number, number, number];
export const PARK: [number, number] = [20, 19];
const HALF = PARK.map((v) => v / 2) as [number, number], PI = Math.PI;
/** Where things stand: x, z, turn. */
const AT = {
  screen: [-3.5, -7.9, 0], pair: [-3.5, -4.15, PI], left: [-5.6, -2.35, PI], right: [-1.4, -2.35, PI], deckL: [-6.15, -4.3, PI - 0.32], deckR: [-0.85, -4.3, PI + 0.32], projector: [-3.5, -1.95, PI],
  cart: [2.55, -5.75, 0], big: [7.0, -6.9, 0], bench: [6.7, -5.0, 0], swing: [5.7, -1.15, 0], slide: [-5.95, 2.75, PI / 2], seesaw: [4.95, 4.2, 0], bench2: [-5.3, 6.2, 0], gate: [0, 8.75, 0],
} as const satisfies Record<string, readonly [number, number, number]>;

/* ---------- ground shapes ---------- */
const BOX: [number, number, number, number] = [-HALF[0] + 0.1, -HALF[1] + 0.1, HALF[0] - 0.1, HALF[1] + 0.03];
const path: Field = union(1.1,
  trail([[0, 9.9], [0, 7.4], [0.35, 5], [0.45, 2.4], [0.7, -0.6], [1.1, -2.6], [2.3, -4.1]], 1.5),
  disc(0.45, 2.1, 1.95), disc(2.45, -4.2, 1.25),
  trail([[0.45, 2.1], [3, 1.95], [5.6, 1.5], [7.3, 1.95], [7.95, 3.7], [7.3, 5.6], [5, 6.35], [2.6, 6.2], [0.2, 5.4]], 1.12),
  trail([[0.2, 5.6], [-2, 6.3], [-4.2, 7.1], [-6.3, 7.05], [-7.55, 5.9], [-7.5, 4.2]], 1.12), trail([[0.45, 2.1], [-1.4, 2.35], [-2.8, 2.6]], 1.12), trail([[2.6, -3.9], [4.6, -3.7], [6.7, -4]], 1.2));
const terrace: Field = rrect(-3.5, -4.15, 7.3, 5.7, 1.1);
const padSwing: Field = rrect(5.7, -1.15, 4.3, 3.5, 1.1), padSlide: Field = rrect(-5.6, 2.45, 6.4, 2.9, 1.1), padSeesaw: Field = rrect(4.95, 4.2, 3.7, 1.7, 0.8);
/** the sampling box of a pad, on the same grid whatever its place */
const around = (x: number, z: number, w: number, d: number): [number, number, number, number] => [x - w / 2 - 0.4, z - d / 2 - 0.4, x + w / 2 + 0.4, z + d / 2 + 0.4];
const HILLS: [number, number, number, number][] = [[9.2, -8.7, 1.0, 2.1], [-9.4, -8.9, 0.8, 1.7], [4.6, -9.6, 0.5, 1.5], [-9.9, 6.6, 0.42, 1.4], [9.9, 7.8, 0.45, 1.4], [9.9, 1.6, 0.35, 1.1], [-9.9, -1.6, 0.4, 1.2]];
const hill: Field = (x, z) => HILLS.reduce((s, [a, b, h, r]) => { const q = ((x - a) ** 2 + (z - b) ** 2) / (r * r); return s + (q < 4 ? h * (1 - q / 4) ** 2 : 0); }, 0);

/** Takes the lamps' and string lights' halo balls out and says where they were, so that one mesh can draw them all. */
function takeHalos(root: THREE.Object3D): Glow[] {
  const out: Glow[] = [], gone: THREE.Object3D[] = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(); root.updateMatrixWorld(true);
  root.traverse((o) => { if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name !== "park-halo") return; gone.push(o); o.geometry.computeBoundingSphere(); const b = o.geometry.boundingSphere!;
    for (let i = 0; i < (o instanceof THREE.InstancedMesh ? o.count : 1); i++) { m.copy(o.matrixWorld); if (o instanceof THREE.InstancedMesh) m.multiply((o.getMatrixAt(i, HERE), HERE)); m.decompose(v, q, s); const r = b.radius * s.x; v.copy(b.center).applyMatrix4(m); out.push({ at: v.toArray() as V3, r, strength: 0.3 }); } });
  gone.forEach((o) => o.removeFromParent()); return out;
}
const HERE = new THREE.Matrix4();

/** Builds at once. For a page that must not stop: `steps()`. */
export function buildPlace(): Place { return atOnce(steps()); }
/** The same in small steps: take one per frame. Each yields how far it is (0 to 1), the last one returns the place:
    `const g = steps(); let s = g.next(); while (!s.done) { await nextFrame(); s = g.next(); } const park = s.value;` */
export function* steps(): Generator<number, Place, void> {
  let done = 0; const STEPS = 74, tick = () => Math.min(0.99, ++done / STEPS);
  function* grow<T>(g: Generator<void, T>): Generator<number, T> { for (;;) { const s = g.next(); if (s.done) return s.value; yield tick(); } }
  const root = new THREE.Group(); root.name = "park";
  const obstacles: Place["obstacles"] = [], spots: Place["spots"] = {}, mounts: Mounts = {}, people: Place["people"] = [], night: ((n: boolean) => void)[] = [], still = new THREE.Group(); root.add(still);
  const pieces: Record<string, Piece> = {};
  /* put a piece down: its footprint becomes an obstacle, its anchors come back in place space */
  const drop = (key: string, p: Piece, [x, z, ry]: readonly [number, number, number], solid: "box" | "none" = "box") => {
    p.position.set(x, 0, z); p.rotation.y = ry; still.add(p); pieces[key] = p; p.updateMatrixWorld(true);
    const [w, d] = p.userData.piece.footprint, c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    if (solid === "box" && w > 0) obstacles.push([x, z, +(w * c + d * s).toFixed(3), +(w * s + d * c).toFixed(3)]);
    if (p.userData.setNight) night.push(p.userData.setNight);
    const v = new THREE.Vector3(), out: Record<string, Anchor> = {};
    for (const a of p.userData.piece.anchors) { p.localToWorld(v.set(...a.at)); const at = v.toArray() as V3; p.localToWorld(v.set(a.approach[0], 0, a.approach[1])); const o = obstacles[obstacles.length - 1]; if (solid === "box" && o) { const ux = v.x - at[0], uz = v.z - at[2], l = Math.hypot(ux, uz) || 1; for (let i = 0; i < 12 && Math.abs(v.x - o[0]) < o[2] / 2 + 0.27 && Math.abs(v.z - o[1]) < o[3] / 2 + 0.27; i++) { v.x += (ux / l) * 0.05; v.z += (uz / l) * 0.05; } } out[a.name] = { name: a.name, at, facing: Math.atan2(Math.sin(a.facing + ry), Math.cos(a.facing + ry)), pose: a.pose, approach: [v.x, v.z] }; }
    return out;
  };
  const spot = (name: string, a: Anchor | undefined, m?: THREE.Object3D) => { if (!a) throw new Error(`no anchor for ${name}`); spots[name] = { ...a, name }; if (m) mounts[name] = m; };
  const guest = (kind: string, a: Anchor | undefined, does: string) => { if (a) people.push({ kind, at: a, does }); };

  /* ---------- ground ---------- */
  const worn = union(0.3, path, terrace, padSwing, padSlide, padSeesaw);
  const rise: Field = (x, z) => { const h = hill(x, z); return h > 0 ? h * THREE.MathUtils.smoothstep(worn(x, z), 0.1, 1.2) : 0; };
  root.add(yield* grow(growLawn(PARK[0], PARK[1], { r: 1.9, worn, hill: rise }))); yield tick();
  still.add(yield* grow(pavementSteps(path, BOX, { top: 0.012, color: "sand", rimColor: "linen", rim: 0.12 }))); yield tick();
  still.add(pavement(terrace, around(-3.5, -4.15, 7.3, 5.7), { top: 0.024, color: "blush", rimColor: "cream", rim: 0.16 }));
  still.add(pavement(padSwing, around(5.7, -1.15, 4.3, 3.5), { top: 0.018, color: "butter", rimColor: "cream", rim: 0.13 }), pavement(padSlide, around(-5.6, 2.45, 6.4, 2.9), { top: 0.018, color: "sky", rimColor: "cream", rim: 0.13 }), pavement(padSeesaw, around(4.95, 4.2, 3.7, 1.7), { top: 0.018, color: "sage", rimColor: "cream", rim: 0.13 }));

  root.add(flagstones(path, BOX, { top: 0.012, keep: union(0.1, terrace, padSwing, padSlide, padSeesaw, disc(0.45, 2.1, 0.75)) })); yield tick();

  /* ---------- open-air cinema: the game's "play" step sits here, facing the screen ---------- */
  yield tick(); const screen = yield* grow(growScreen()); drop("screen", screen, AT.screen); yield tick();
  const pair = drop("pair", buildCinemaSeats(2, "seat"), AT.pair); spot("play-tuan", pair["seat-1"]); spot("play-shu", pair["seat-0"]); yield tick();
  const left = drop("left", buildCinemaSeats(2, "l"), AT.left); yield tick(); const right = drop("right", buildCinemaSeats(2, "r"), AT.right);
  guest("visitor-a", left["l-0"], "看電影"); guest("visitor-b", left["l-1"], "看電影"); guest("visitor-c", right["r-0"], "看電影，吃爆米花");
  pieces.right!.userData.fold?.(1, 1); for (const q of ["pair", "left", "right"]) pieces[q]!.traverse((o) => { if (o.name.startsWith("mv-fold")) o.name = "fold"; }); yield tick(); // the seats stay as they are now
  const deckL = drop("deckL", buildDeckChair(), AT.deckL); yield tick(); const deckR = drop("deckR", buildDeckChair(), AT.deckR); spot("deck-tuan", deckL.deck); spot("deck-shu", deckR.deck); yield tick();
  const projector = yield* grow(growProjector(Math.abs(AT.projector[1] - AT.screen[1]) - 0.75, 0.55)); drop("projector", projector, AT.projector); for (const o of [...projector.children]) if (/^mv-(reel|crank)/.test(o.name)) joinNow(o); yield tick();
  const cart = yield* grow(growSnackCart()), ca = drop("cart", cart, AT.cart); const beside = (a?: Anchor): Anchor | undefined => a && { ...a, at: [a.at[0] - 0.3, a.at[1], a.at[2]], approach: [a.approach[0] - 0.3, a.approach[1]] }; // to the left, so that the seller stays in view
  spot("snack-tuan", beside(ca["snack-a"])); spot("snack-shu", beside(ca["snack-b"])); guest("vendor", ca.vendor, "賣爆米花和飲料"); yield tick();

  /* ---------- rides ---------- */
  const swing = yield* grow(growSwing()), sw = drop("swing", swing, AT.swing), sb = obstacles[obstacles.length - 1]!, sm = swing.userData.mounts as Mounts; spot("swing-tuan", sw["swing-l"], sm["swing-l"]); spot("swing-shu", sw["swing-r"], sm["swing-r"]); sb[1] += 0.18; sb[3] -= 0.36; /* behind the seats somebody can stand and push */ for (const o of [...swing.children]) if (o.name.startsWith("mv-")) joinNow(o); yield tick();
  const slide = buildSlide(), sl = drop("slide", slide, AT.slide), lm = slide.userData.mounts as Mounts; spot("slide-tuan", sl["slide-a"], lm["slide-a"]); spot("slide-shu", sl["slide-b"], lm["slide-b"]); { const q = spots["slide-shu"]!; q.approach = [q.approach[0], q.approach[1] + 0.62]; } yield tick(); // side by side at the steps, not on one spot
  const seesaw = buildSeesaw(), se = drop("seesaw", seesaw, AT.seesaw), em = seesaw.userData.mounts as Mounts; spot("seesaw-tuan", se["seesaw-l"], em["seesaw-l"]); spot("seesaw-shu", se["seesaw-r"], em["seesaw-r"]); for (const o of [...seesaw.children]) if (o.name.startsWith("mv-")) joinNow(o); yield tick();

  /* ---------- benches, gate, lamps ---------- */
  const b1 = drop("bench", buildBench(), AT.bench); spot("bench-tuan", b1["bench-l"]); spot("bench-shu", b1["bench-r"]);
  yield tick(); const b2 = drop("bench2", buildBench(), AT.bench2); guest("visitor-d", b2["bench-l"], "坐著休息看花"); yield tick();
  const gate = buildGate(); drop("gate", gate, AT.gate, "none"); for (const [x, z, w, d] of gate.userData.solids as [number, number, number, number][]) obstacles.push([x + AT.gate[0], z + AT.gate[1], w, d]);
  const glows: Glow[] = [], glow = (x: number, z: number, r: number, k = 0.34) => { glows.push({ at: [x, 0.08, z], r, strength: k, flat: true }); }; yield tick();
  for (const [i, [x, z]] of ([[1.65, 6.6], [-1.75, 3.55], [2.75, 0.75], [4.5, -4.75], [-3.3, 5.75]] as const).entries()) { drop(`lamp${i}`, buildLamp(), [x, z, 0]); glow(x, z, 1.9); }
  glow(AT.cart[0], AT.cart[1] + 1, 1.9); glow(AT.screen[0], AT.screen[1] + 1.9, 3, 0.35); yield tick();

  /* ---------- string lights around the cinema and across the plaza ---------- */
  const poles: [number, number][] = [[-7.55, -1.05], [0.55, -1.35], [-7.6, -6.75], [0.75, -7.0]]; const hook: V3[] = [];
  poles.forEach(([x, z], i) => { const p = buildLightPole(3.05); drop(`pole${i}`, p, [x, z, 0]); const h = p.userData.hook as V3; hook.push([x + h[0], h[1], z + h[2]]); });
  const lights = stringLights([{ a: hook[2]!, b: hook[0]! }, { a: hook[0]!, b: hook[1]!, sag: 0.75 }, { a: hook[1]!, b: hook[3]! }]); root.add(lights); night.push(lights.userData.setNight);
  glows.push(...takeHalos(root)); const shine = glowSprites(glows, WARM); root.add(shine); night.push(shine.userData.setNight); yield tick();

  /* ---------- plants ---------- */
  const green = new THREE.Group(); root.add(green);
  const plant = (p: Piece, x: number, z: number, s = 1, ry = 0, solid = true) => { p.position.set(x, rise(x, z) - 0.02, z); p.rotation.y = ry; p.scale.setScalar(s); green.add(p); const [w, d] = p.userData.piece.footprint, c = Math.abs(Math.cos(ry)), q = Math.abs(Math.sin(ry)); if (solid) obstacles.push([x, z, +((w * c + d * q) * s).toFixed(3), +((w * q + d * c) * s).toFixed(3)]); };
  plant(yield* grow(growBigTree()), AT.big[0], AT.big[1], 1.05, 0.5); yield tick();
  for (const [k, seed, x, z, s] of [["tall", 1, -8.75, -7.5, 1.1], ["tall", 2, -7.6, -8.55, 0.95], ["tall", 3, 0.75, -8.6, 1.05], ["round", 1, 3.55, -8.45, 1.02], ["round", 2, -9, -4.4, 0.95], ["blossom", 1, -9, 7, 1], ["blossom", 2, 9, 2.35, 0.95], ["round", 3, 9.1, -3.2, 0.9], ["tall", 4, -8.9, -0.6, 0.85]] as const) { plant(yield* grow(growTree(k, seed)), x, z, s, seed * 1.9); yield tick(); }
  for (const [seed, f, x, z, s, ry] of [[1, "blush", -9.15, 4.75, 0.9, 1.3], [2, undefined, 9.15, 7.3, 1.05, -0.5], [3, "butter", 1.9, -8.55, 0.9, 0], [4, "lilac", 9.05, 5.35, 0.95, 1.2], [5, undefined, -9.2, 1, 0.8, 1.4], [6, "butter", 5.2, -8.9, 0.85, 0.2], [7, "blush", 9.2, -0.4, 0.85, 1.5]] as const) plant(buildBush(seed, f), x, z, s, ry); yield tick();
  plant(buildFlowerBed(1.25, 1.25, 4), 0.45, 2.1);
  plant(buildHedge(6.1), -5.05, 8.95); plant(buildHedge(6.1), 5.05, 8.95); yield tick();
  plant(buildFlowerBed(2.3, 0.95, 1), 2.75, 7.75); plant(buildFlowerBed(2.3, 0.95, 2), -2.55, 7.95); plant(buildFlowerBed(1.7, 0.85, 3), -2.55, 0.35, 1, 0.1);
  yield tick(); for (const _ of joinPlants(green)) yield tick();
  const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(), blocked = (x: number, z: number, m: number) => obstacles.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + m && Math.abs(z - b) < d / 2 + m);
  const scatter = (n: number, gap: number, clump: number) => { const out: [number, number][] = []; for (let i = 0; out.length < n && i < n * 30; i++) { const cx = (rnd() - 0.5) * (PARK[0] - 1), cz = (rnd() - 0.5) * (PARK[1] - 1), k = 1 + Math.floor(rnd() * clump); for (let j = 0; j < k && out.length < n; j++) { const x = cx + (rnd() - 0.5) * 0.9, z = cz + (rnd() - 0.5) * 0.9; if (rrect(0, 0, PARK[0], PARK[1], 1.9)(x, z) < -0.35 && worn(x, z) > gap && !blocked(x, z, 0.08) && hill(x, z) < 0.02) out.push([x, z]); } } return out; };
  root.add(grassTufts(scatter(230, 0.14, 4)), daisies(scatter(150, 0.25, 7))); yield tick();

  for (const _ of joinParts(still)) yield tick();

  /* petals under the two blossom trees by day, fireflies over the grass at night */
  const petals = [[-9, 7], [9, 2.35]].map(([x, z]) => { const e = fallingPetals({ area: [2.3, 2.3], height: 2, n: 12 }); e.object.position.set(x!, 0, z!); root.add(e.object); return e; });
  const flies = [[-5.6, 4.9, 6, 2], [6.5, -3, 6, 3]].map(([x, z, w, d]) => { const e = fireflies({ area: [w!, d!], height: 1.4, n: 9 }); e.object.position.set(x!, 0.1, z!); root.add(e.object); return e; });

  /* ---------- light and movement ---------- */
  const lamp = new THREE.PointLight("#ffd9a0", 0, 9, 1.6), picture = new THREE.PointLight("#c9b8ff", 0, 8, 1.6); lamp.position.set(0.9, 2.6, 1.6); picture.position.set(AT.screen[0], 2.2, AT.screen[1] + 1.7); root.add(lamp, picture);
  const on: Record<string, boolean> = { film: true }, k: Record<string, number> = { "swing-l": 0, "swing-r": 0, slide: 0, seesaw: 0, rock: 0 }; let last = NaN, dark: boolean | null = null;
  const update = (t: number, isNight: boolean) => {
    const dt = Number.isNaN(last) ? 0 : THREE.MathUtils.clamp(t - last, 0, 0.1); last = t;
    if (isNight !== dark) { dark = isNight; night.forEach((f) => f(isNight)); petals.forEach((e) => (isNight ? e.stop() : e.start())); flies.forEach((e) => (isNight ? e.start() : e.stop())); lamp.intensity = isNight ? 9 : 0; picture.intensity = isNight ? 7 : 0; }
    for (const q in k) if (q !== "slide") k[q] = THREE.MathUtils.clamp(k[q]! + (on[q] ? dt / 2.5 : -dt / (q === "seesaw" ? 4 : 2.5)), 0, 1);
    k.slide = on.slide ? 1 : 0;
    const soft = (v: number) => v * v * (3 - 2 * v), side = swing.userData.side as number[];
    side[0] = Math.max(0.07, soft(k["swing-l"]!)); side[1] = Math.max(0.07, soft(k["swing-r"]!)); swing.userData.animate!(1, t);
    seesaw.userData.rock = soft(k.rock!); seesaw.userData.animate!(soft(Math.min(1, k.seesaw! * 2)), t); slide.userData.animate!(k.slide!, t);
    cart.userData.animate?.(1, t); projector.userData.animate?.(on.film ? 1 : 0, t); if (on.film) screen.userData.update(t, isNight);
    for (const e of petals) e.update(t, dt); for (const e of flies) e.update(t, dt);
    lights.userData.update(t, isNight); swayTime(t);
  };
  return { group: root, size: PARK, obstacles, spots, people, update, mounts, setActive: (ride, v) => { on[ride] = v; } };
}

/** Walks a grid from the gate with a body of SIZE.bodyR and says which spots or people can't be reached. Empty = all fine. */
export function unreachable(p: Place, step = 0.1): string[] {
  const [w, d] = p.size, nx = Math.round(w / step), nz = Math.round(d / step), r = SIZE.bodyR, free = (x: number, z: number) => Math.abs(x) < w / 2 - r && Math.abs(z) < d / 2 - r && !p.obstacles.some(([a, b, ow, od]) => { const dx = Math.max(Math.abs(x - a) - ow / 2, 0), dz = Math.max(Math.abs(z - b) - od / 2, 0); return dx * dx + dz * dz < r * r; });
  const X = (i: number) => (i + 0.5) * step - w / 2, Z = (j: number) => (j + 0.5) * step - d / 2, seen = new Uint8Array(nx * nz), id = (x: number, z: number) => Math.floor((z + d / 2) / step) * nx + Math.floor((x + w / 2) / step), q = [id(0, d / 2 - 0.35)]; seen[q[0]!] = 1;
  while (q.length) { const c = q.pop()!, i = c % nx, j = (c - i) / nx; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const m = i + a, n = j + b, e = n * nx + m; if (m < 0 || n < 0 || m >= nx || n >= nz || seen[e] || !free(X(m), Z(n))) continue; seen[e] = 1; q.push(e); } }
  return [...Object.values(p.spots), ...p.people.map((o) => ({ ...o.at, name: `${o.kind}` }))].filter((a) => !seen[id(...a.approach)]).map((a) => `${a.name} @ ${a.approach.map((v) => v.toFixed(2))}`);
}
