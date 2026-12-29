/* The finished supermarket: everything in its place, the five shopping steps of the game, the trolley that rolls along,
   products that go from the shelf into the trolley, over the belt and into the bag.
   Origin = middle of the hall floor, entrance towards +Z. Put `group` anywhere; all numbers here are in the shop's own space. */
import * as THREE from "three";
import type { Anchor, Piece } from "../shared/kit";
import { lazy, mat, put, rbox, roundSign, run, slab, type Good, type V3 } from "./bits";
import { bakeSlices, hide } from "./bake";
import { SEEN } from "./seen";
import { Nav, Rail, type P2, type Rect, type Turned } from "./nav";
import { buildFruitIsland, buildProduceStand, goodsProduce, islandSlices, producePicks, standSlices } from "./produce";
import { buildChilledCase, caseSlices, buildIceBucket, chilledPicks, goodsChilled, iconFish, iconSteak } from "./chilled";
import { buildDrinkFridge, buildSnackShelf, freshAt, fridgeSlices, shelfSlices, fridgePicks, goodsPacked, iconMilk, snackPicks, snackPicks1 } from "./snacks";
import { bakeryPicks, breadSlices, buildBakeryWall, buildBreadTable, goodsBakery, iconCroissant } from "./bakery";
import { basket, buildBasketStack, buildCart, buildCartRow, type CartUserData } from "./cart";
import { beltPath, beltSpeed, buildCheckout, checkoutSlices, paperBag } from "./checkout";
import { areaSign, BAYS, buildFloor, entranceSlices, buildFlowerCart, buildPendants, buildPlant, ENTRANCE_AT, HALL, wallSlices } from "./shell";

void iconFish;
export interface PlacePerson { kind: string; at: Anchor; does: string }
export interface Walker { x: number; z: number; /** radians, 0 looks along +Z */ heading: number; /** units a second */ speed: number; /** what the hands do; "push" = both hands on the trolley */ action: "push" | "take" | null; /** what the eyes follow */ look: V3 | null }
export interface MarketStep { label: string; /** where the two stand when the step is reached */ tuan: Anchor; shu: Anchor; /** where the trolley stops: centre and direction of its nose */ cart: Turned; goods: string[] }
export interface MarketPlace {
  group: THREE.Group; size: [number, number]; obstacles: Rect[]; spots: Record<string, Anchor>; people: PlacePerson[];
  update: (t: number, night: boolean) => void;
  /** the game's MARKET_STEPS, same order and labels */ steps: MarketStep[];
  /** go to a step: both walk there, the trolley rolls along, the step's products move. `now` jumps without walking. */ setStep: (i: number, now?: boolean) => void;
  readonly step: number; /** true while somebody walks or products travel */ readonly busy: boolean;
  /** put the two characters here every frame while they shop: root.position.x/z and update(dt, speed, heading) */ walkers: { tuan: Walker; shu: Walker };
  /** boxes to tap, with the game's own labels and texts */ hits: { label: string; at: V3; size: V3; text: string }[];
  /** every pieces' own anchors in shop space, e.g. "bakeryWall/use-left" */ anchors: Record<string, Anchor>;
  nav: Nav; openFridge: (door: number, k: number) => void;
}

const GOODS: Record<string, Good> = { ...goodsProduce, ...goodsChilled, ...goodsPacked, ...goodsBakery };
const PI = Math.PI, smooth = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };
const spot = (name: string, x: number, z: number, facing: number): Anchor => ({ name, at: [x, 0, z], facing, pose: "stand", approach: [x, z] });
const turnTo = (a: number, b: number, k: number) => { let d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return a + d * k; };

/* ------------------------------------------------ floor plan ------------------------------------------------ */
interface Placed { key: string; make: () => Piece; x: number; z: number; ry?: number }
const PLAN: Placed[] = [
  { key: "produce", make: () => buildProduceStand(), x: -6.2, z: -1.0 },
  { key: "fruit", make: () => buildFruitIsland(), x: -6.3, z: 3.1 },
  { key: "fridge", make: buildDrinkFridge, x: BAYS.drinks.x, z: -7.06 },
  { key: "meat", make: buildChilledCase, x: BAYS.meat.x, z: -4.9 },
  { key: "ice", make: buildIceBucket, x: -3.72, z: -4.75 },
  { key: "bread", make: buildBakeryWall, x: BAYS.bakery.x, z: -7.07 },
  { key: "table", make: buildBreadTable, x: 6.8, z: -4.1 },
  { key: "snacks", make: () => buildSnackShelf(0), x: 0.5, z: -1.2 },
  { key: "pantry", make: () => buildSnackShelf(1), x: 0.5, z: 1.6 },
  { key: "checkout", make: buildCheckout, x: 6.75, z: 2.3 },
  { key: "carts", make: buildCartRow, x: -4.6, z: 6.35 },
  { key: "baskets", make: buildBasketStack, x: 3.75, z: 6.75, ry: PI },
  { key: "flowers", make: buildFlowerCart, x: 5.0, z: 8.55 },
  { key: "plant-1", make: buildPlant, x: -9.35, z: 6.8 },
  { key: "plant-2", make: buildPlant, x: 9.35, z: 6.8 },
  { key: "plant-3", make: buildPlant, x: 3.42, z: -6.95 },
];

/* ------------------------------------------------ shopping steps ------------------------------------------------ */
const PUSH = 0.77; // from the pushing person to the middle of the trolley
const cartAt = (x: number, z: number, ry: number): Turned => ({ x, z, w: 0.72, d: 1.05, ry });
const pusher = (c: Turned): P2 => [c.x - Math.sin(c.ry) * PUSH, c.z - Math.cos(c.ry) * PUSH];
interface Take { good: string; from: THREE.Matrix4; slot: number; who: "tuan" | "shu" }

const STEPS: MarketStep[] = [
  { label: "推車入場", tuan: spot("推車入場/小團", -0.75, 5.35, PI), shu: spot("推車入場/小鼠", 0.35, 5.25, PI), cart: cartAt(-0.75, 5.35 - PUSH, PI), goods: [] },
  { label: "蔬菜水果", tuan: spot("蔬菜水果/小團", -4.45, 0.26, PI), shu: spot("蔬菜水果/小鼠", -5.45, 0.26, PI), cart: cartAt(-3.3, 0.55, PI), goods: ["carrot", "mushroom", "corn"] },
  { label: "肉零食", tuan: spot("肉零食/小團", -1.76, -3.9, PI), shu: spot("肉零食/小鼠", 0.5, -2.14, 0), cart: cartAt(-0.45, -3.12, PI / 2), goods: ["steak", "drumsticks", "chipsYellow", "cookies", "chipsGreen"] },
  { label: "收銀付錢", tuan: spot("收銀付錢/小團", 7.25, 3.22, PI), shu: spot("收銀付錢/小鼠", 8.25, 3.22, PI), cart: cartAt(4.75, 3.75, PI / 2), goods: [] },
  { label: "回家補貨", tuan: spot("回家補貨/小團", 1.0, 8.75, 0), shu: spot("回家補貨/小鼠", 1.85, 8.75, 0), cart: cartAt(4.75, 3.75, PI / 2), goods: [] },
];
/** The trolley's way round the shop, always forwards: corners between one stop and the next. */
const LEGS: P2[][] = [
  [[-0.9, 3.4], [-3.0, 3.0]],
  [[-2.75, -1.4], [-2.75, -3.12]],
  [[3.75, -3.12], [3.75, 3.75]],
  [[6.6, 3.95], [6.6, 5.75], [0.9, 5.75], [-0.75, 6.6]],
];
/** Slots of the trolley for the eight products, tall ones at the nose. */
const SLOTS: Record<string, number> = { carrot: 2, mushroom: 3, corn: 4, steak: 6, drumsticks: 7, chipsYellow: 9, cookies: 0, chipsGreen: 10 };

/* ------------------------------------------------ building in small slices ------------------------------------------------ */
interface Pick { good: string; at: V3; turn?: number; tilt?: number; rot?: V3; scale?: number; anchor?: string }
/** Products lying ready to be taken: by the couple during a step, or just there for the look. */
const PICKS: [key: string, picks: Pick[], who: "tuan" | "shu", step: number, only?: string][] = [
  ["produce", producePicks, "tuan", 1], ["meat", chilledPicks, "tuan", 2], ["snacks", snackPicks, "shu", 2, "use-back"],
  ["pantry", snackPicks1, "shu", -1], ["fridge", fridgePicks, "shu", -1], ["bread", bakeryPicks, "shu", -1],
];
const lying0 = (p: Pick) => new THREE.Matrix4().compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromEuler(p.rot ? new THREE.Euler(...p.rot) : new THREE.Euler(p.tilt ?? 0, p.turn ?? 0, 0)), new THREE.Vector3().setScalar(p.scale ?? 1));
const ORDER = STEPS.flatMap((s) => s.goods);
/** What the two take during a round, in the order of the steps, and what stays: worked out once from the lists above. */
const { TAKES, STAY } = (() => {
  const TAKES: Take[] = [], STAY: Record<string, Pick[]> = {};
  for (const [key, picks, who, step, only] of PICKS) for (const p of picks) {
    if (!GOODS[p.good]) continue;
    if (step >= 0 && STEPS[step]!.goods.includes(p.good) && !TAKES.some((t) => t.good === p.good) && (!only || p.anchor === only)) {
      const q = PLAN.find((o) => o.key === key)!; TAKES.push({ good: p.good, from: new THREE.Matrix4().makeTranslation(q.x, 0, q.z).multiply(lying0(p)), slot: SLOTS[p.good]!, who });
    } else (STAY[key] ??= []).push(p);
  }
  TAKES.sort((a, b) => ORDER.indexOf(a.good) - ORDER.indexOf(b.good));
  return { TAKES, STAY };
})();

/** One part of the shop: made in slices, merged with its neighbours of the same corner. */
export interface Cell { key: string; corner: string; make: () => Generator<unknown, THREE.Group>; placed?: Placed }
const once = (f: () => THREE.Group) => function* () { return f(); };
const CORNER: Record<string, string> = { produce: "left", fruit: "left", carts: "left", "plant-1": "left", fridge: "chill", ice: "chill", meat: "chill", bread: "bakery", table: "bakery", "plant-3": "bakery", snacks: "middle", pantry: "middle", checkout: "till", baskets: "till", "plant-2": "till", flowers: "till" };
const SLICES: Record<string, () => Generator<void, Piece>> = { produce: () => standSlices(), fruit: () => islandSlices(), meat: caseSlices, bread: breadSlices, fridge: fridgeSlices, checkout: checkoutSlices, snacks: () => shelfSlices(0), pantry: () => shelfSlices(1) };

/** On the back of the produce stand, seen when the camera goes round: framed panels and a round apple. */
function standBack(g: THREE.Group) {
  const by = 0.6, bz = -0.664;
  for (const x of [-1.52, 0, 1.52]) { put(g, rbox(1.36, 0.92, 0.03, 0.012, 1), mat("cream", "satin"), { at: [x, by, bz] }); put(g, rbox(1.24, 0.8, 0.034, 0.012, 1), mat("sage", "satin"), { at: [x, by, bz - 0.004] }); }
  const seal = roundSign("cream", () => { const a = goodsProduce.apple!(), h = new THREE.Group(); a.scale.set(2, 2, 0.8); a.position.y = -0.13; h.add(a); return h; }, 0.25); seal.position.set(0, by, bz - 0.03); seal.rotation.y = PI; g.add(seal);
}
function signs() {
  const g = new THREE.Group();
  for (const [b, icon] of [[BAYS.meat, iconSteak], [BAYS.bakery, iconCroissant]] as const) { const s = areaSign(icon, b.color); s.position.set(b.x, 0, HALL.z0); g.add(s); }
  // the milk sign stands on the fridge, whose top would hide one on the wall
  const milk = roundSign(BAYS.drinks.color, iconMilk, 0.34); milk.position.set(BAYS.drinks.x, 2.24, -6.86); milk.rotation.x = -0.16; g.add(milk);
  put(g, slab(0.5, 0.05, 0.16, 0.07, 0.016), mat("cream", "satin"), { at: [BAYS.drinks.x, 1.885, -6.83] });
  return g;
}
export const CELLS: Cell[] = [
  { key: "floor", corner: "hall", make: once(() => buildFloor()) }, { key: "walls", corner: "hall", make: wallSlices }, { key: "lamps", corner: "hall", make: once(buildPendants) }, { key: "signs", corner: "hall", make: once(signs) },
  { key: "door", corner: "hall", make: function* () { const d = yield* entranceSlices(); d.position.set(...ENTRANCE_AT); return d; } },
  ...PLAN.map((p): Cell => ({ key: p.key, corner: CORNER[p.key] ?? "middle", placed: p, make: function* () {
    const o: Piece = SLICES[p.key] ? yield* SLICES[p.key]!() : p.make(); yield;
    // things that belong to the piece stand in its own space, before it is turned and moved
    for (const q of STAY[p.key] ?? []) { const g = goodsPacked[q.good] ? freshAt(q.good, 1) : GOODS[q.good]!(); // as light as their neighbours on the shelf
      lying0(q).decompose(g.position, g.quaternion, g.scale); o.add(g); }
    if (p.key === "produce") standBack(o);
    o.position.set(p.x, 0, p.z); o.rotation.y = p.ry ?? 0; return o;
  } })),
];
/** The trolley only turns around its own axis, so faces hidden from above stay hidden. */
export const CART: Cell = { key: "cart", corner: "", make: once(() => { const c = buildCart(); c.name = "cart"; return c; }) };
/** The bag 小團 carries out: it turns around its own axis too. */
export const BAG: Cell = { key: "bag", corner: "", make: once(() => paperBag(true)) };
/** Runs a maker without letting its pieces merge themselves: the shop is merged once, at the end. */
export function* loose<T>(g: Generator<unknown, T>): Generator<void, T> {
  for (;;) { lazy.on = true; let r: IteratorResult<unknown, T>; try { r = g.next(); } finally { lazy.on = false; } if (r.done) return r.value; yield; }
}

/** The whole shop at once: about half a second. For a page that must not stop, use steps(). */
export function buildPlace(): MarketPlace { return run(steps()); }

/** The same shop in small slices: call next() until it is done, the finished shop is the last value. Yields how far it is, 0 to 1. */
export function* steps(): Generator<number, MarketPlace> {
  const group = new THREE.Group(); group.name = "market";
  const pieces: Record<string, Piece> = {}, obstacles: Rect[] = [], anchors: Record<string, Anchor> = {}, corners: Record<string, THREE.Group> = {};
  let door!: THREE.Group, done = 0;
  for (const c of CELLS) {
    const made = loose(c.make()); let r = made.next(); while (!r.done) { yield (done / CELLS.length) * 0.6; r = made.next(); }
    const o = r.value; hide(o, SEEN[c.key]); done++;
    let corner = corners[c.corner]; if (!corner) { corner = corners[c.corner] = new THREE.Group(); corner.name = `market-${c.corner}`; group.add(corner); }
    corner.add(o); if (c.key === "door") door = o;
    if (c.placed) {
      const p = c.placed, ry = p.ry ?? 0, i = (o as Piece).userData.piece, co = Math.cos(ry), s = Math.sin(ry); pieces[p.key] = o as Piece;
      const [w, d] = i.footprint, side = Math.abs(s) > 0.5; if (w) obstacles.push([p.x, p.z, side ? d : w, side ? w : d]);
      const at = (x: number, z: number): P2 => [p.x + x * co + z * s, p.z - x * s + z * co];
      for (const a of i.anchors) { const q = at(a.at[0], a.at[2]), e = at(a.approach[0], a.approach[1]); anchors[`${p.key}/${a.name}`] = { ...a, at: [q[0], a.at[1], q[1]], facing: a.facing + ry, approach: e }; }
    }
    yield (done / CELLS.length) * 0.6;
  }

  // walls as solids: four sides, the front one open at the entrance, and the planters outside
  const { x0, x1, z0, z1, wall, doorX, doorW } = HALL, L = doorX - doorW / 2, R = doorX + doorW / 2, out = wall + 0.12;
  obstacles.push([0, z0 - out / 2, x1 - x0 + 1, out], [x0 - out / 2, 0, out, z1 - z0], [x1 + out / 2, 0, out, z1 - z0]);
  obstacles.push([(x0 + L) / 2, z1 + 0.32, L - x0, 0.64], [(x1 + R) / 2, z1 + 0.32, x1 - R, 0.64]);
  yield 0.6;
  const nav = new Nav(obstacles, x0, z0, x1, HALL.porch - 0.1);

  yield 0.62;

  /* products */
  const cart = run(loose(CART.make())); hide(cart, SEEN.cart); cart.name = "mv-cart"; group.add(cart);
  const slots = (cart.userData as unknown as CartUserData).slots, takes = TAKES;
  const things = takes.map((t) => { const o = new THREE.Group(); o.name = `mv-good-${t.good}`; o.add(GOODS[t.good]!()); group.add(o); return o; });
  const bag = new THREE.Group(); bag.name = "mv-bag"; const full = run(loose(BAG.make())); hide(full, SEEN.bag); bag.add(full); bag.visible = false; group.add(bag);
  yield 0.65;

  const list = [...Object.values(corners), cart, ...things, bag];
  for (const [i, o] of list.entries()) for (const _ of bakeSlices(o, 8, i > Object.keys(corners).length)) { void _; yield 0.65 + (Math.min(i, 6) / 6) * 0.33; }
  yield 0.98;
  const bulbs: THREE.Mesh[] = []; group.traverse((o) => { if (o.name.startsWith("lamp-") && o instanceof THREE.Mesh) bulbs.push(o); });
  const bulbMat = bulbs[0] ? (bulbs[0].material as THREE.MeshStandardMaterial).clone() : null; if (bulbMat) for (const b of bulbs) b.material = bulbMat;

  /* ---- movement ---- */
  const walkers = { tuan: {} as Walker, shu: {} as Walker };
  const cartNow = { ...STEPS[0]!.cart }; let rolled = 0;
  type Move = { rail: Rail; s: number; speed: number; end: number; done: boolean };
  let step = 0, phase: "idle" | "toCart" | "push" | "toSpot" | "act" = "idle", tuanMove: Move | null = null, shuMove: Move | null = null, legs: { rail: Rail; s: number; speed: number } | null = null, clock = 0, last = NaN, cartStop = 0, wait = 0;
  const place = (w: Walker, a: Anchor) => Object.assign(w, { x: a.at[0], z: a.at[2], heading: a.facing, speed: 0, action: null, look: null });
  const go = (w: Walker, to: P2, end: number, extra: Turned[], speed = 1.25): Move => { const p = nav.path([w.x, w.z], to, extra) ?? [[w.x, w.z], to]; const rail = new Rail(p, 0.3); return { rail, s: 0, speed: Math.max(speed, rail.length / 7), end, done: false }; };
  const walk = (w: Walker, m: Move | null, dt: number, other?: Walker) => {
    if (!m || m.done) { w.speed = 0; return true; }
    const left = m.rail.length - m.s, v = m.speed * Math.min(1, 0.35 + left * 1.6, 0.4 + m.s * 2), n = m.rail.at(m.s + v * dt);
    if (other && wait < 1.2 && Math.hypot(n[0] - other.x, n[1] - other.z) < 0.5 && Math.hypot(n[0] - other.x, n[1] - other.z) < Math.hypot(w.x - other.x, w.z - other.z)) { wait += dt; w.speed = 0; return false; }
    m.s += v * dt; const q = m.rail.at(m.s), a = m.rail.at(m.s + 0.18); w.x = q[0]; w.z = q[1]; w.speed = v;
    if (Math.hypot(a[0] - q[0], a[1] - q[1]) > 0.02 && left > 0.12) w.heading = turnTo(w.heading, Math.atan2(a[0] - q[0], a[1] - q[1]), Math.min(1, dt * 9)); else w.heading = turnTo(w.heading, m.end, Math.min(1, dt * 8));
    if (m.s >= m.rail.length) { m.done = true; w.heading = m.end; w.speed = 0; return true; }
    return false;
  };
  /** The whole way from one trolley stop to another, walked by the person pushing. */
  const route = (from: number, to: number) => {
    const pts: P2[] = []; let i = from;
    const stop = (k: number, first: boolean) => { const c = STEPS[k]!.cart, p = pusher(c), f: P2 = [c.x + Math.sin(c.ry) * 0.15, c.z + Math.cos(c.ry) * 0.15]; if (first) pts.push(p); else pts.push(p); pts.push(f); };
    stop(i, true); do { pts.push(...LEGS[i]!); i = (i + 1) % 4; if (i !== to) stop(i, false); } while (i !== to);
    const c = STEPS[to]!.cart; pts.push(pusher(c), [c.x, c.z]);
    return new Rail(pts, 0.75);
  };

  /* ---- products: where each one is ---- */
  type State = "shelf" | "cart" | "belt" | "bag"; const state: State[] = takes.map(() => "shelf"), fly: { from: THREE.Matrix4; t: number }[] = takes.map(() => ({ from: new THREE.Matrix4(), t: 1 }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), P2v = new THREE.Vector3(), Q2 = new THREE.Quaternion(), S2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const till = PLAN.find((p) => p.key === "checkout")!, till3 = (v: V3) => P2v.set(till.x + v[0], v[1], till.z + v[2]);
  const lying: Record<string, number> = { chipsYellow: -1.35, chipsGreen: -1.35 };
  const RUN = 0.8; let beltGo = 0, act = 0, paid = false, beltT = 0;
  const goal = (i: number) => { // M = where product i belongs now
    const t = takes[i]!, st = state[i]!;
    if (st === "shelf") M.copy(t.from);
    else if (st === "cart") { const s = slots[t.slot]!; Q.setFromAxisAngle(UP, cartNow.ry); P.set(...s).applyQuaternion(Q); P.x += cartNow.x; P.z += cartNow.z; Q2.setFromEuler(new THREE.Euler(lying[t.good] ?? 0, 0, 0)); if (lying[t.good]) P.y += 0.05; M.compose(P, Q.multiply(Q2), S.set(1, 1, 1)); }
    else {
      const go3 = Math.max(0, beltGo - i * 0.3), a = beltPath.from, b = beltPath.to, c = beltPath.scan, d = beltPath.bag, L1 = b[0] - a[0], L2 = c[0] - b[0], L3 = d[0] - c[0], u = go3;
      let x: number, y: number; if (u < L1) { x = a[0] + u; y = a[1]; } else if (u < L1 + L2) { x = b[0] + u - L1; y = a[1] + (c[1] - a[1]) * ((u - L1) / L2); } else { const k = Math.min(1, (u - L1 - L2) / L3); x = c[0] + L3 * k; y = k < 0.7 ? c[1] + Math.sin((k / 0.7) * PI * 0.5) * 0.32 : c[1] + 0.32 - ((k - 0.7) / 0.3) * 0.5; if (k >= 1) state[i] = "bag"; }
      till3([x, y, a[2]]); M.compose(P2v, Q.setFromAxisAngle(UP, 0.25 * ((i % 3) - 1)), S.setScalar(0.92));
    }
  };
  const settle = (dt: number) => things.forEach((o, i) => {
    goal(i); const f = fly[i]!; o.visible = state[i] !== "bag";
    if (f.t >= 1) { M.decompose(o.position, o.quaternion, o.scale); return; }
    f.t = Math.min(1, f.t + dt / 0.62); const k = smooth(f.t); M.decompose(P, Q, S); f.from.decompose(o.position, Q2, S2);
    const h = Math.max(o.position.y, P.y); o.position.lerp(P, k); o.position.y += Math.sin(k * PI) * (0.32 + Math.max(0, h - 0.8) * 0.3); o.quaternion.copy(Q2).slerp(Q, k); o.scale.copy(S2).lerp(S, k);
  });
  const send = (i: number, to: State) => { goal(i); const o = things[i]!; o.updateMatrix(); fly[i]!.from.copy(o.matrix); fly[i]!.t = 0; state[i] = to; };
  const stepOf = (i: number) => STEPS.findIndex((s) => s.goods.includes(takes[i]!.good));

  const arrive = (i: number) => { // everything as it is once step i is finished
    takes.forEach((_, k) => { state[k] = i >= 3 ? "bag" : stepOf(k) <= i ? "cart" : "shelf"; fly[k]!.t = 1; });
    Object.assign(cartNow, STEPS[Math.min(i, 3)]!.cart); cartStop = Math.min(i, 3); place(walkers.tuan, STEPS[i]!.tuan); place(walkers.shu, STEPS[i]!.shu);
    if (i === 0) { walkers.tuan.action = "push"; } phase = "idle"; legs = null; tuanMove = shuMove = null; paid = i >= 3; act = 0; settle(0);
  };
  const setStep = (i: number, now = false) => {
    i = Math.max(0, Math.min(STEPS.length - 1, Math.round(i)));
    if (now || (i === 0 && step === 4)) { step = i; arrive(i); return; }
    if (i === step && phase !== "idle") return; if (i === step) return;
    const from = step; step = i; wait = 0; act = 0; beltGo = 0;
    // a step that is skipped or cut short is finished at once, going back empties what comes later
    takes.forEach((_, k) => { const own = stepOf(k); if (i === 0 || (i < from && own >= i)) { state[k] = "shelf"; fly[k]!.t = 1; } else if (own < i && state[k] === "shelf") send(k, "cart"); if (i < 3 && state[k] !== "shelf") state[k] = "cart"; if (i === 4) state[k] = "bag"; });
    paid = i === 4;
    if (phase === "push" && legs) { arrive(from); step = i; }
    if (i === 4) { phase = "toSpot"; tuanMove = go(walkers.tuan, STEPS[4]!.tuan.approach, 0, [cartNow]); shuMove = go(walkers.shu, STEPS[4]!.shu.approach, 0, [cartNow]); return; }
    phase = "toCart"; tuanMove = go(walkers.tuan, pusher(cartNow), cartNow.ry, [cartNow]);
    shuMove = null; clock = 0;
  };
  yield 0.99;
  arrive(0);

  let doorK = 0, tillK = 0, drawer = 0;
  const update = (t: number, night: boolean) => {
    const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t; clock += dt;
    const { tuan, shu } = walkers, goal4 = STEPS[step]!;
    if (phase === "toCart") { if (walk(tuan, tuanMove, dt)) { phase = "push"; tuan.action = "push"; const rail = route(cartStop, step); legs = { rail, s: PUSH, speed: Math.min(2.1, Math.max(1.2, rail.length / 8)) }; } }
    else if (phase === "push" && legs) {
      const left = legs.rail.length - legs.s, v = legs.speed * Math.min(1, 0.25 + left * 1.2, 0.3 + (legs.s - PUSH) * 1.2); legs.s = Math.min(legs.rail.length, legs.s + v * dt);
      const a = legs.rail.at(legs.s - PUSH), b = legs.rail.at(legs.s), h = Math.atan2(b[0] - a[0], b[1] - a[1]);
      tuan.x = a[0]; tuan.z = a[1]; tuan.heading = h; tuan.speed = v; rolled += v * dt;
      cartNow.ry = h; cartNow.x = a[0] + Math.sin(h) * PUSH; cartNow.z = a[1] + Math.cos(h) * PUSH;
      if (legs.s >= legs.rail.length - 1e-3) { Object.assign(cartNow, goal4.cart); cartStop = step; legs = null; tuan.speed = 0; phase = "toSpot"; if (step === 0) { phase = "idle"; } else { tuan.action = null; tuanMove = go(tuan, goal4.tuan.approach, goal4.tuan.facing, [cartNow]); } }
    }
    if (phase !== "idle" && phase !== "act") {
      if (!shuMove && clock > 0.7 && step < 4) shuMove = go(shu, goal4.shu.approach, goal4.shu.facing, [goal4.cart]);
      const near = Math.hypot(shu.x - cartNow.x, shu.z - cartNow.z), m = shuMove;
      if (m && !m.done && phase === "push" && near < 1.05 && wait < 2.5 && (() => { const n = m.rail.at(m.s + 0.1); return Math.hypot(n[0] - cartNow.x, n[1] - cartNow.z) < near; })()) { wait += dt; shu.speed = 0; } else walk(shu, m, dt, tuan);
    } else if (shuMove && !shuMove.done) walk(shu, shuMove, dt, tuan);
    if (phase === "toSpot" && walk(tuan, tuanMove, dt) && (!shuMove || shuMove.done)) { phase = step === 4 ? "idle" : "act"; act = 0; }
    if (phase === "act") {
      act += dt; const mine = takes.map((_, k) => k).filter((k) => (step === 3 ? true : stepOf(k) === step));
      if (step < 3) {
        mine.forEach((k, n) => { if (state[k] === "shelf" && act > 0.35 + n * 0.75) send(k, "cart"); });
        tuan.look = shu.look = null; tuan.action = shu.action = null;
        mine.forEach((k, n) => { const w = walkers[takes[k]!.who]; if (act > n * 0.75 - 0.1 && act < 1.0 + n * 0.75) { w.action = "take"; const q = things[k]!.position; w.look = [q.x, q.y, q.z]; } });
        if (act > 0.9 + mine.length * 0.75) { phase = "idle"; tuan.action = shu.action = null; tuan.look = shu.look = null; }
      } else {
        mine.forEach((k, n) => { if (state[k] === "cart" && act > 0.2 + n * 0.3) send(k, "belt"); });
        if (act > 0.9) { beltGo += dt * RUN; } if (!paid && state.every((s) => s === "bag")) { paid = true; act = 100; }
        if (paid && act > 102) phase = "idle";
      }
    }
    // things that follow
    cart.position.set(cartNow.x, 0, cartNow.z); cart.rotation.y = cartNow.ry; cart.userData.animate?.(rolled, t); settle(dt);
    const running = step === 3 && phase === "act" && !paid; tillK += ((running ? 0.6 : 0) - tillK) * Math.min(1, dt * 5); drawer += ((paid && phase === "act" && step === 3 ? 1 : 0) - drawer) * Math.min(1, dt * 6);
    beltT += dt * (RUN / beltSpeed); pieces.checkout!.userData.animate?.(drawer > 0.02 ? 0.8 + drawer * 0.2 : running ? 0.6 : 0, beltT);
    const byDoor = [tuan, shu].some((w) => Math.abs(w.x - ENTRANCE_AT[0]) < 1.6 && Math.abs(w.z - ENTRANCE_AT[2]) < 1.7); doorK += ((byDoor ? 1 : 0) - doorK) * Math.min(1, dt * 4); door.userData.animate?.(doorK, t);
    bag.visible = step === 4; if (bag.visible) { const h = tuan.heading; bag.position.set(tuan.x - Math.cos(h) * 0.34, 0.1 + (tuan.speed > 0 ? Math.abs(Math.sin(t * 7)) * 0.02 : 0), tuan.z + Math.sin(h) * 0.34); bag.rotation.y = h + PI / 2; }
    if (bulbMat) bulbMat.emissiveIntensity = night ? 2.2 : 0.9;
  };
  update(0, false); last = NaN;

  const spots: Record<string, Anchor> = {};
  for (const s of STEPS) { spots[s.label] = s.tuan; spots[`${s.label}/小團`] = s.tuan; spots[`${s.label}/小鼠`] = s.shu; }
  Object.assign(spots, { "蔬菜水果區": anchors["produce/use-left"]!, "肉類海鮮區": anchors["meat/use-left"]!, "零食飲料麵包區": anchors["snacks/use-left"]!, "收銀付錢區": anchors["checkout/pay"]!, "購物推車": spot("購物推車", -2.95, 6.35, -PI / 2) });
  const box = (key: string, label: string, text: string, h?: number) => { const p = PLAN.find((q) => q.key === key)!, i = pieces[key]!.userData.piece; return { label, text, at: [p.x, (h ?? i.height) / 2, p.z] as V3, size: [i.footprint[0] + 0.2, h ?? i.height, i.footprint[1] + 0.3] as V3 }; };
  const VEG = "蔬菜水果區：蘋果香蕉葡萄胡蘿蔔西蘭花，挑新鮮的放推車", MEAT = "肉類海鮮區：牛排五花肉雞腿魚蝦，今晚加菜", SNACK = "零食飲料麵包區：薯片汽水牛奶麵包甜甜圈，拿一點";
  const hits = [box("produce", "蔬菜水果區", VEG), box("fruit", "蔬菜水果區", VEG), box("meat", "肉類海鮮區", MEAT), ...["snacks", "pantry", "fridge", "bread", "table"].map((k) => box(k, "零食飲料麵包區", SNACK)), box("checkout", "收銀付錢", "收銀付錢：掃碼結帳，裝袋回家補冰箱"), box("carts", "購物推車", "推一輛購物車，慢慢逛")];

  const beside = (a: Anchor, dx: number): Anchor => ({ ...a, at: [a.at[0] + dx, a.at[1], a.at[2]], approach: [a.approach[0] + dx, a.approach[1]] });
  const people: PlacePerson[] = [
    { kind: "cashier", at: anchors["checkout/staff"]!, does: "收銀員：掃碼、收錢、裝袋" },
    { kind: "counterStaff", at: beside(anchors["meat/staff"]!, -0.85), does: "肉類海鮮師傅：切肉、秤重" },
    { kind: "shopper", at: anchors["pantry/use-right"]!, does: "提著購物籃挑果醬和飲料（手上放 basket()）" },
    { kind: "shopper", at: anchors["table/use-right"]!, does: "挑可頌和甜甜圈" },
  ];
  return { group, size: [HALL.x1 - HALL.x0 + wall * 2, HALL.porch - z0 + wall], obstacles, spots, people, update, steps: STEPS, setStep, walkers, hits, anchors, nav,
    get step() { return step; }, get busy() { return phase !== "idle"; }, openFridge: (n, k) => (pieces.fridge!.userData as { openDoor?: (n: number, k: number) => void }).openDoor?.(n, k) };
}
export { basket };
