/* The finished supermarket: everything in its place, the five shopping steps of the game, the trolley that is pushed along.
   Products lie on the shelf until somebody takes one: then they are where the hand is, and from there they go into the trolley,
   onto the belt, past the scanner and into the bag.
   Origin = middle of the hall floor, entrance towards +Z. Put `group` anywhere; all numbers here are in the shop's own space. */
import * as THREE from "three";
import type { Anchor, Piece } from "../shared/kit";
import { lazy, mat, put, rbox, roundSign, run, slab, type Good, type V3 } from "./bits";
import { bakeSlices, hide } from "./bake";
import { SEEN } from "./seen";
import { Nav, Rail, type P2, type Rect, type Turned } from "./nav";
import { buildFruitIsland, buildProduceStand, goodsProduce, islandSlices, producePicks, produceTop, standSlices } from "./produce";
import { buildChilledCase, caseSlices, buildIceBucket, chilledPicks, goodsChilled, iconFish, iconSteak } from "./chilled";
import { buildDrinkFridge, buildSnackShelf, freshAt, fridgeSlices, shelfSlices, fridgePicks, goodsPacked, iconMilk, snackPicks, snackPicks1 } from "./snacks";
import { bakeryPicks, breadSlices, buildBakeryWall, buildBreadTable, goodsBakery, iconCroissant } from "./bakery";
import { basket, buildBasketStack, buildCart, buildCartRow, type CartUserData } from "./cart";
import { beltSpeed, buildCheckout, checkoutSlices, paperBag } from "./checkout";
import { areaSign, BAYS, buildFloor, entranceSlices, buildFlowerCart, buildPendants, buildPlant, ENTRANCE_AT, HALL, wallSlices } from "./shell";

void iconFish;
export interface PlacePerson { kind: string; at: Anchor; does: string }
export interface Walker { x: number; z: number; /** radians, 0 looks along +Z */ heading: number; /** units a second */ speed: number; /** what the hands do; "push" = both hands on the trolley */ action: "push" | "take" | null; /** what the eyes follow */ look: V3 | null }
export interface MarketStep { label: string; /** where the two stand when the step is reached */ tuan: Anchor; shu: Anchor; /** where the trolley stops: centre and direction of its nose */ cart: Turned; goods: string[] }
/** Where a product is: on its shelf, in somebody's hand, in the trolley, on the belt, in the cashier's hand, behind the till, in the bag. */
export type GoodState = "shelf" | "hand" | "cart" | "belt" | "scan" | "bay" | "bag";
export interface Good3 { good: string; /** moves; while `state` is "hand" whoever holds it puts it where the hand is */ node: THREE.Group; state: GoodState; /** number of its step, -1 = belongs to other shoppers */ step: number; /** only looked at and put back */ browse: boolean; /** where a hand takes it, in its own space */ grip: V3 }
export interface MarketPlace {
  group: THREE.Group; size: [number, number]; obstacles: Rect[]; spots: Record<string, Anchor>; people: PlacePerson[];
  update: (t: number, night: boolean) => void;
  /** the game's MARKET_STEPS, same order and labels */ steps: MarketStep[];
  /** go to a step: both walk there, the trolley is pushed along. `now` puts them there. */ setStep: (i: number, now?: boolean) => void;
  readonly step: number; /** true while the trolley is pushed or somebody walks to a step */ readonly busy: boolean;
  /** The shop moves this one just now: put them where `walkers` says, every frame. Otherwise they are free. */ leads: (who: "tuan" | "shu") => boolean;
  walkers: { tuan: Walker; shu: Walker };
  /** Nobody at the trolley yet: it waits. */ alone: boolean;
  /** At the entrance step they push it slowly round the shelves: null, or how long they have been standing still at `look`. */ readonly stroll: { rest: number; look: V3 } | null;
  goods: Good3[]; /** out of the hand, to where it belongs now; on the belt at x, z */ drop: (k: number, to: GoodState, x?: number, z?: number) => void;
  /** the middle of the trolley and its direction */ readonly cart: Turned; /** a point of the trolley's own space in the shop */ inCart: (p: V3, out: THREE.Vector3) => THREE.Vector3;
  /** number of the product the cashier has in hand, -1 = none */ readonly scanning: number; readonly paid: boolean; pay: () => void;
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

const STEPS: MarketStep[] = [
  { label: "推車入場", tuan: spot("推車入場/小團", -0.75, 5.35, PI), shu: spot("推車入場/小鼠", -1.43, 5.3, PI), cart: cartAt(-0.75, 5.35 - PUSH, PI), goods: [] },
  { label: "蔬菜水果", tuan: spot("蔬菜水果/小團", -3.45, 0.55 + PUSH, PI), shu: spot("蔬菜水果/小鼠", -4.42, 0.12, PI), cart: cartAt(-3.45, 0.55, PI), goods: ["onion", "carrot", "apple"] },
  { label: "肉零食", tuan: spot("肉零食/小團", -0.45 - PUSH, -3.12, PI / 2), shu: spot("肉零食/小鼠", 0.39, -1.98, 0), cart: cartAt(-0.45, -3.12, PI / 2), goods: ["steak", "drumsticks", "chipsYellow", "chipsGreen"] },
  { label: "收銀付錢", tuan: spot("收銀付錢/小團", 4.95, 3.14, 0), shu: spot("收銀付錢/小鼠", 5.55, 3.14, 0), cart: cartAt(5.0, 3.82, PI / 2), goods: [] },
  { label: "回家補貨", tuan: spot("回家補貨/小團", 1.0, 8.75, 0), shu: spot("回家補貨/小鼠", 1.85, 8.75, 0), cart: cartAt(5.0, 3.82, PI / 2), goods: [] },
];
/** The trolley's way round the shelves, always forwards: up the left aisle past the vegetables, along the meat, down to the till and back. */
const RING: P2[] = [[-3.45, 3.05], [-3.45, -0.1], [-2.75, -1.3], [-2.75, -3.12], [3.75, -3.12], [3.75, 3.6]];
/** From where it stops at a step: corners before the ring, the ring's corner that comes next, and the last one on the way to the step. */
const LEAVE: { lead: P2[]; next: number }[] = [
  { lead: [[-0.9, 3.4]], next: 0 }, { lead: [], next: 1 }, { lead: [], next: 4 }, { lead: [[6.6, 3.95], [6.6, 5.75], [0.9, 5.75]], next: 0 },
];
const LAST = [5, 0, 3, 5];
/** Where they stop for a moment while they stroll, after this corner of the ring: trolley there, eyes on that. */
const RESTS: Record<number, { at: P2; look: V3 }> = {
  0: { at: [-3.45, 0.55], look: [-4.6, 0.8, -0.5] }, 3: { at: [-0.45, -3.12], look: [-0.7, 0.8, -4.7] }, 4: { at: [3.75, -1.2], look: [6.2, 0.9, -3.9] }, 5: { at: [0.6, 3.4], look: [0.3, 0.9, 1.8] },
};
/** In the trolley: x, how far above its floor, z (nose +), turn. */
const SLOTS: Record<string, [x: number, up: number, z: number, turn: number]> = {
  chipsYellow: [-0.1, 0, 0.33, 0.1], chipsGreen: [0.11, 0, 0.32, -0.1], onion: [0.11, 0, 0.18, 0], carrot: [0.03, 0.005, 0.07, 1.45], apple: [-0.09, 0.05, -0.02, 0.4],
  steak: [0.01, 0, -0.21, 0.04], drumsticks: [0, 0.075, -0.19, -0.06],
};

/* ------------------------------------------------ building in small slices ------------------------------------------------ */
interface Pick { good: string; at: V3; turn?: number; tilt?: number; rot?: V3; scale?: number; anchor?: string }
/** Products of the lists that lie ready on the shelves; the first of the named ones may be taken, the others stay. */
const PICKS: [key: string, picks: Pick[], take: readonly string[], only?: string][] = [
  ["produce", producePicks, ["carrot", "mushroom", "corn"]], ["meat", chilledPicks, ["steak", "drumsticks"]], ["snacks", snackPicks, ["chipsYellow", "cookies", "chipsGreen"], "use-back"],
  ["pantry", snackPicks1, []], ["fridge", fridgePicks, []], ["bread", bakeryPicks, []],
];
const lying0 = (p: Pick) => new THREE.Matrix4().compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromEuler(p.rot ? new THREE.Euler(...p.rot) : new THREE.Euler(p.tilt ?? 0, p.turn ?? 0, 0)), new THREE.Vector3().setScalar(p.scale ?? 1));
/** Taken, looked at and put back again. */
const BROWSE: Record<string, number> = { cabbage: 1, cookies: 2 };
/** Lie loose and stay: nobody can reach that far in. */
const LOOSE = ["mushroom", "corn"];
interface Take { good: string; from: THREE.Matrix4; step: number; browse: boolean }
const { TAKES, STAY, REST } = (() => {
  const TAKES: Take[] = [], STAY: Record<string, Pick[]> = {}, REST: { good: string; from: THREE.Matrix4 }[] = [], done = new Set<string>();
  const add = (key: string, p: Pick, step?: number) => {
    const q = PLAN.find((o) => o.key === key)!, from = new THREE.Matrix4().makeTranslation(q.x, 0, q.z).multiply(lying0(p));
    if (LOOSE.includes(p.good)) { REST.push({ good: p.good, from }); return; }
    TAKES.push({ good: p.good, from, step: step ?? BROWSE[p.good] ?? STEPS.findIndex((s) => s.goods.includes(p.good)), browse: step !== undefined || p.good in BROWSE });
  };
  for (const [key, picks, take, only] of PICKS) for (const p of picks) {
    if (!GOODS[p.good]) continue;
    if (take.includes(p.good) && !done.has(p.good) && (!only || p.anchor === only)) { done.add(p.good); add(key, p); } else (STAY[key] ??= []).push(p);
  }
  for (const p of produceTop) add("produce", p);
  // two for the other shoppers: each lies over the same one of the shelf
  const over = (p: Pick): Pick => ({ ...p, at: [p.at[0], p.at[1] + 0.003, p.at[2]], scale: (p.scale ?? 1) * 1.012 });
  add("pantry", over(snackPicks1.find((p) => p.good === "jamPurple" && p.anchor === "use-right")!), -1);
  add("table", over({ good: "croissant", at: [0.55, 0.827, 0.26], turn: -0.2, scale: 1.12 }), -1);
  return { TAKES, STAY, REST };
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
/** A full bag, for a look at it on its own. */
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
  for (const r of REST) { const g = GOODS[r.good]!(); r.from.decompose(g.position, g.quaternion, g.scale); corners.left!.add(g); }
  yield 0.6;
  const nav = new Nav(obstacles, x0, z0, x1, HALL.porch - 0.1);

  yield 0.62;

  /* products */
  const cart = run(loose(CART.make())); hide(cart, SEEN.cart); cart.name = "mv-cart"; group.add(cart);
  const floors = (cart.userData as unknown as CartUserData).slots.slice(0, 8), takes = TAKES;
  const things = takes.map((t) => { const o = new THREE.Group(); o.name = `mv-good-${t.good}`; o.add(GOODS[t.good]!()); group.add(o); return o; });
  const goods = takes.map((t, k): Good3 => {
    const b = new THREE.Box3().setFromObject(things[k]!), flat = b.max.y < 0.12 && b.max.x > 0.15; // a tray is held by its near edge
    return { good: t.good, node: things[k]!, state: "shelf", step: t.step, browse: t.browse, grip: [0, b.max.y * (flat ? 0.5 : 0.82), flat ? b.max.z - 0.02 : (b.max.z + b.min.z) / 2] };
  });
  yield 0.65;

  const list = [...Object.values(corners), cart, ...things];
  for (const [i, o] of list.entries()) for (const _ of bakeSlices(o, 8, i > Object.keys(corners).length)) { void _; yield 0.65 + (Math.min(i, 6) / 6) * 0.33; }
  yield 0.98;
  const bulbs: THREE.Mesh[] = []; group.traverse((o) => { if (o.name.startsWith("lamp-") && o instanceof THREE.Mesh) bulbs.push(o); });
  const bulbMat = bulbs[0] ? (bulbs[0].material as THREE.MeshStandardMaterial).clone() : null; if (bulbMat) for (const b of bulbs) b.material = bulbMat;

  /* ---- movement ---- */
  const walkers = { tuan: {} as Walker, shu: {} as Walker };
  const cartNow = { ...STEPS[0]!.cart }; let rolled = 0;
  type Move = { rail: Rail; s: number; speed: number; end: number; done: boolean };
  let step = 0, phase: "idle" | "toCart" | "push" | "toSpot" | "stroll" = "idle", tuanMove: Move | null = null, shuMove: Move | null = null, legs: { rail: Rail; s: number; speed: number } | null = null, clock = 0, last = NaN, wait = 0;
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
  /** The rest of the way: corners before the ring, then the ring from `next` on. */
  let joinMove: Move | null = null;
  let lead: P2[] = LEAVE[0]!.lead, next = LEAVE[0]!.next;
  /** Corners still ahead on the way to a step; `ring` = its number there, or -1. */
  let ahead: { p: P2; ring: number; s: number }[] = [];
  const nearestOn = (rail: Rail, p: P2, from: number) => { let best = from, bd = 1e9; for (let s = from; s < Math.min(rail.length, from + 30); s += 0.05) { const q = rail.at(s), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd - 1e-3) { bd = d; best = s; } else if (bd < 0.8 && d > bd + 1.5) break; } return best; };
  const isAt = (c: Turned) => Math.hypot(c.x - cartNow.x, c.z - cartNow.z) < 0.12 && Math.abs(turnTo(0, cartNow.ry - c.ry, 1)) < 0.2;
  /** The whole way from where the trolley is to a step, walked by the person pushing. */
  const route = (to: number) => {
    const c = STEPS[to]!.cart, { x, z } = cartNow, fx = Math.sin(cartNow.ry), fz = Math.cos(cartNow.ry), way: { p: P2; ring: number }[] = lead.map((p) => ({ p, ring: -1 })), free = !lead.length;
    const via = (...list: P2[]) => { for (const p of list) way.push({ p, ring: -1 }); };
    if (to === 0 && !free) via([-0.75, 6.6]);
    else if (free && ((to === 1 && next === 1 && z > c.z + 0.1) || (to === 2 && next === 4 && x < c.x - 0.1))) void 0; // straight on
    // just gone past: round in the aisle instead of round the whole shop
    else if (free && to === 1 && next >= 1 && next <= 3 && z > -2.4) via([x + fx * 0.7, z + fz * 0.7], [-2.35, z + fz * 0.7], [-2.35, 2.6], [-3.45, 2.95]);
    else if (free && to <= 2 && to > 0 && next === 4 && x < 2.4) { via([x + 0.7, -3.12], [x + 0.7, -2.35]); if (to === 2) via([-2.1, -2.35], [-2.1, -3.12]); else via([-2.35, -2.35], [-2.35, 2.6], [-3.45, 2.95]); }
    else if (free && to === 3 && next === 0 && x > -1.6) via([x - 0.7, z], [x - 0.7, 4.7], [2.9, 4.7], [3.5, 3.82]);
    else { let i = next; way.push({ p: RING[i]!, ring: i }); while (i !== LAST[to]) { i = (i + 1) % RING.length; way.push({ p: RING[i]!, ring: i }); } if (to === 0) via([3.0, 5.75], [0.9, 5.75], [-0.75, 6.6]); }
    if (way.length || Math.hypot(c.x - x, c.z - z) > 1.2) via(pusher(c)); via([c.x, c.z]);
    const rail = new Rail([pusher(cartNow), [x + fx * 0.15, z + fz * 0.15], ...way.map((w) => w.p)], 0.75);
    let s = PUSH; ahead = way.map((w) => ({ ...w, s: (s = nearestOn(rail, w.p, s)) }));
    return rail;
  };
  const roll = (rail: Rail, s: number) => { // both hands on the handle: the trolley is where the rail says
    const a = rail.at(s - PUSH), b = rail.at(s), h = Math.atan2(b[0] - a[0], b[1] - a[1]), { tuan } = walkers;
    tuan.x = a[0]; tuan.z = a[1]; tuan.heading = h; cartNow.ry = h; cartNow.x = a[0] + Math.sin(h) * PUSH; cartNow.z = a[1] + Math.cos(h) * PUSH;
  };

  /** 小鼠 goes along with him: on his left, between him and the shelves, or behind him where it is narrow. */
  const PLACES: P2[] = [[0.68, -0.12], [0.52, -0.4], [0, -0.78]];
  const beside = (dt: number, pace: number) => {
    const { tuan, shu } = walkers, h = tuan.heading, fx = Math.sin(h), fz = Math.cos(h), rx = shu.x - tuan.x, rz = shu.z - tuan.z, along = rx * fx + rz * fz, left = rx * fz - rz * fx;
    let tx = shu.x, tz = shu.z, most = pace + 0.75;
    if (along > -0.35 && left < 0.3) { // on the wrong side: lets the trolley pass first
      most = 1.1; if (along < 2.4 && left > -0.72) { tx -= fz * 0.4; tz += fx * 0.4; }
    } else for (const [l, b] of PLACES) { tx = tuan.x + fz * l + fx * b; tz = tuan.z - fx * l + fz * b; if (!nav.hits(tx, tz, [])) break; }
    const dx = tx - shu.x, dz = tz - shu.z, d = Math.hypot(dx, dz), v = Math.min(most, d * 4), go1 = d > 0.03 && v > 0.08 ? v : 0;
    if (go1) {
      const sx = (dx / d) * go1 * dt, sz = (dz / d) * go1 * dt;
      if (!nav.hits(shu.x + sx, shu.z + sz, [], 0.2)) { shu.x += sx; shu.z += sz; } else if (!nav.hits(shu.x + Math.sign(sx) * go1 * dt, shu.z, [], 0.2)) shu.x += Math.sign(sx) * go1 * dt; else if (!nav.hits(shu.x, shu.z + Math.sign(sz) * go1 * dt, [], 0.2)) shu.z += Math.sign(sz) * go1 * dt;
      shu.heading = turnTo(shu.heading, d > 0.12 ? Math.atan2(dx, dz) : h, Math.min(1, dt * 7));
    }
    const nx = shu.x - tuan.x, nz = shu.z - tuan.z, near = Math.hypot(nx, nz) || 1; // never closer than an arm
    if (near < 0.55) { const q = Math.min(0.55 - near, dt * 2.2) / near; if (!nav.hits(shu.x + nx * q, shu.z + nz * q, [], 0.2)) { shu.x += nx * q; shu.z += nz * q; } }
    shu.speed = go1;
  };

  /* ---- a slow round between the shelves, side by side ---- */
  let alone = false;
  const LAPS = 9, REST_FOR = 8.5, PACE = 0.82;
  let walkRound: { rail: Rail; s: number; v: number; rests: { s: number; look: V3 }[]; corners: number[]; n: number; rest: number } | null = null;
  const setOut = () => {
    const pts: P2[] = [pusher(cartNow), [cartNow.x, cartNow.z], ...LEAVE[0]!.lead], N = RING.length; for (let i = 0; i < LAPS * N; i++) pts.push(RING[i % N]!);
    const rail = new Rail(pts, 0.75), rests = [{ s: PUSH, look: [0.3, 0.9, 2.0] as V3 }], corners: number[] = [];
    let at = PUSH; for (let i = 0; i < LAPS * N; i++) { const r = RESTS[i % N]; at = nearestOn(rail, RING[i % N]!, at); corners.push(at); if (r) rests.push({ s: (at = nearestOn(rail, r.at, at)), look: r.look }); }
    walkRound = { rail, s: PUSH, v: 0, rests, corners, n: 0, rest: 0 };
  };
  const strollOn = (dt: number) => {
    const w = walkRound!, { tuan, shu } = walkers, r = w.rests[w.n];
    if (alone) { w.v = tuan.speed = shu.speed = 0; w.rest = 0; return; }
    if (r && r.s - w.s < 0.02) { w.v = 0; w.rest += dt; if (w.rest > REST_FOR) { w.n++; w.rest = 0; } }
    else { w.rest = 0; const left = r ? r.s - w.s : 9; w.v += (PACE - w.v) * Math.min(1, dt * 1.6); w.v = Math.min(w.v, 0.12 + left * 1.3); w.s = Math.min(r ? r.s : w.rail.length, w.s + w.v * dt); }
    roll(w.rail, w.s); tuan.speed = w.v; tuan.action = "push"; rolled += w.v * dt;
    while (w.corners.length && w.corners[0]! < w.s + 0.3) { w.corners.shift(); next = (next + 1) % RING.length; lead = []; }
    beside(dt, w.v);
    if (w.v > 0.05) return;
    const h = tuan.heading, face = r && w.rest > 0.3 && w.rest < REST_FOR - 0.5 ? (w.rest < REST_FOR * 0.62 ? Math.atan2(r.look[0] - shu.x, r.look[2] - shu.z) : Math.atan2(tuan.x - shu.x, tuan.z - shu.z)) : h;
    shu.heading = turnTo(shu.heading, face, Math.min(1, dt * 5));
  };

  const NOW = { rest: 0, look: RESTS[0]!.look };
  const strollNow = (w: NonNullable<typeof walkRound>) => { NOW.rest = w.rest; NOW.look = (w.rests[w.n] ?? w.rests[0]!).look; return NOW; };

  /* ---- products: where each one is ---- */
  const fly = takes.map(() => ({ from: new THREE.Matrix4(), t: 1, time: 0.4, arc: 0.05, /** out of one place, into the other: nobody carried it */ swap: false }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), P2v = new THREE.Vector3(), Q2 = new THREE.Quaternion(), S2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const till = PLAN.find((p) => p.key === "checkout")!;
  /** On the belt they run up to STOP, one behind the other; there the cashier takes them, past the glass, down the slide. */
  const STOP = till.x - 0.36, GAP = 0.25, BELT_Y = 0.765, SCAN_TIME = 1.1, beltX = takes.map(() => 0), beltZ = takes.map(() => 0), bayOf = takes.map(() => -1);
  const BAY: P2[] = [[7.84, 2.46], [7.63, 2.47], [7.84, 2.24], [7.63, 2.25], [7.73, 2.36], [7.84, 2.36], [7.63, 2.36]];
  let scan = -1, scanT = 0, running = 0, act = 0, paid = false, beltT = 0;
  const floorAt = (z: number) => { let y = floors[0]![1], d = 9; for (const f of floors) { const e = Math.abs(f[2] - z); if (e < d) { d = e; y = f[1]; } } return y; };
  const inCart = (p: V3, out: THREE.Vector3) => { const c = Math.cos(cartNow.ry), n = Math.sin(cartNow.ry); return out.set(cartNow.x + p[0] * c + p[2] * n, p[1], cartNow.z - p[0] * n + p[2] * c); };
  const long = (k: number) => (goods[k]!.good === "carrot" ? 0 : goods[k]!.grip[2] > 0.1 ? PI / 2 : 0.25 * ((k % 3) - 1));
  const goal = (k: number) => { // M = where product k belongs now
    const t = takes[k]!, st = goods[k]!.state;
    if (st === "shelf") M.copy(t.from);
    else if (st === "cart") { const [x, up, z, turn] = SLOTS[t.good] ?? [0, 0.1, 0, 0]; inCart([x, floorAt(z) + up, z], P); M.compose(P, Q.setFromAxisAngle(UP, cartNow.ry + turn), S.set(1, 1, 1)); }
    else if (st === "belt") M.compose(P2v.set(beltX[k]!, BELT_Y, beltZ[k]!), Q.setFromAxisAngle(UP, long(k)), S.set(1, 1, 1));
    else if (st === "scan") { const u = smooth((scanT / SCAN_TIME - 0.28) / 0.72); M.compose(P2v.set(STOP + u * 0.86, 0.785 + Math.sin(u * PI) * 0.07, 2.3 - Math.sin(u * PI) * 0.05), Q.setFromAxisAngle(UP, long(k) + u * 0.5), S.set(1, 1, 1)); }
    else if (st === "bay") { const b = BAY[bayOf[k]!] ?? BAY[4]!; M.compose(P2v.set(b[0], 0.672, b[1]), Q.setFromAxisAngle(UP, long(k)), S.set(1, 1, 1)); }
    else M.compose(P2v.set(till.x + 1.36, 0.72, till.z + 0.045), Q.identity(), S.setScalar(0.7));
  };
  const settle = (dt: number) => things.forEach((o, k) => {
    const f = fly[k]!, g = goods[k]!; if (g.state === "hand") { o.visible = true; return; }
    goal(k); o.visible = g.state !== "bag" || f.t < 1;
    if (f.t >= 1) { M.decompose(o.position, o.quaternion, o.scale); return; }
    f.t = Math.min(1, f.t + dt / f.time); M.decompose(P, Q, S); f.from.decompose(o.position, Q2, S2);
    if (f.swap) { const u = f.t < 0.5; if (!u) { o.position.copy(P); o.quaternion.copy(Q); } else o.quaternion.copy(Q2); o.scale.copy(u ? S2 : S).multiplyScalar(Math.max(0.01, Math.abs(1 - f.t * 2))); return; }
    const u = f.t * f.t * (2 - f.t); o.position.lerp(P, u); o.position.y += Math.sin(f.t * PI) * f.arc; o.quaternion.copy(Q2).slerp(Q, u); o.scale.copy(S2).lerp(S, u);
  });
  const send = (k: number, to: GoodState, time = 0.4, arc = 0.05, swap = false) => { const o = things[k]!, f = fly[k]!; o.updateMatrix(); f.from.copy(o.matrix); f.t = 0; f.time = time; f.arc = arc; f.swap = swap; goods[k]!.state = to; };
  const put1 = (k: number, to: GoodState) => { goods[k]!.state = to; fly[k]!.t = 1; };
  const drop = (k: number, to: GoodState, x = 0, z = 0) => { if (to === "belt") { beltX[k] = x; beltZ[k] = z; } send(k, to, to === "shelf" ? 0.25 : 0.38, to === "cart" ? 0.07 : 0.03); };
  const count = (st: GoodState) => { let n = 0; for (const g of goods) if (g.state === st) n++; return n; };
  const till1 = (dt: number) => {
    // first come, first served: each runs up to the one before it
    let limit = STOP, front = -1, moved = false;
    for (let n = 0, below = 1e9; n < goods.length; n++) {
      let k = -1; for (let i = 0; i < goods.length; i++) if (goods[i]!.state === "belt" && beltX[i]! < below && (k < 0 || beltX[i]! > beltX[k]!)) k = i;
      if (k < 0) break; below = beltX[k]!;
      if (fly[k]!.t >= 1 && beltX[k]! < limit - 0.005) { beltX[k] = Math.min(limit, beltX[k]! + dt * 0.5); beltZ[k] = beltZ[k]! + (2.3 - beltZ[k]!) * Math.min(1, dt * 1.5); moved = true; }
      if (front < 0) front = k; limit = Math.min(limit, beltX[k]!) - GAP;
    }
    running += ((moved ? 1 : 0) - running) * Math.min(1, dt * 6);
    if (scan >= 0) { scanT += dt; if (goods[scan]!.state !== "scan") scan = -1; else if (scanT >= SCAN_TIME) { let b = 0; while (b < 6 && goods.some((g, i) => g.state === "bay" && bayOf[i] === b)) b++; bayOf[scan] = b; send(scan, "bay", 0.5, 0); scan = -1; } }
    else if (front >= 0 && beltX[front]! >= STOP - 0.01 && count("bay") < 5) { scan = front; scanT = 0; goods[front]!.state = "scan"; }
  };

  const arrive = (i: number) => { // they stand where step i begins
    goods.forEach((g, k) => put1(k, i === 4 && !g.browse ? "bag" : !g.browse && g.step < i ? "cart" : "shelf"));
    const at = Math.min(i, 3); Object.assign(cartNow, STEPS[at]!.cart); lead = LEAVE[at]!.lead; next = LEAVE[at]!.next; place(walkers.tuan, STEPS[i]!.tuan); place(walkers.shu, STEPS[i]!.shu);
    phase = "idle"; legs = null; walkRound = null; tuanMove = shuMove = joinMove = null; paid = i === 4; act = 0; scan = -1;
    if (i === 0) { walkers.tuan.action = "push"; phase = "stroll"; setOut(); } settle(0);
  };
  const setStep = (i: number, now = false) => {
    i = Math.max(0, Math.min(STEPS.length - 1, Math.round(i)));
    if (now || (i === 0 && step === 4)) { step = i; arrive(i); return; }
    if (i === step) return;
    const from = step, strolling = phase === "stroll"; step = i; wait = 0; act = 0; scan = -1; paid = i === 4;
    // what was left behind on the shelf comes along, going back empties what comes later
    goods.forEach((g, k) => {
      if (g.step < 0) return; const to: GoodState = g.browse ? "shelf" : i === 4 ? "bag" : i > 0 && g.step < i ? "cart" : "shelf";
      if (g.state === to) return; if (g.state === "hand") send(k, to, 0.35); else if (from < i && g.state === "shelf") send(k, to, 0.5, 0, true); else put1(k, to);
    });
    if (phase === "push" && legs) { // on the way already: from here on to the other step
      const on = legs.s, rest = ahead.filter((a) => a.s > on + 0.25), r = rest.findIndex((a) => a.ring >= 0);
      lead = (r < 0 ? rest : rest.slice(0, r)).map((a) => a.p); next = r < 0 ? LEAVE[Math.min(from, 3)]!.next : rest[r]!.ring; if (r < 0 && from === 3) lead.push(...LEAVE[3]!.lead); legs = null;
    } else if (!strolling && phase !== "toCart") { const at = Math.min(from, 3); lead = LEAVE[at]!.lead; next = LEAVE[at]!.next; }
    walkRound = null;
    walkers.tuan.action = walkers.shu.action = null; walkers.tuan.look = walkers.shu.look = null;
    if (i === 4) { phase = "toSpot"; tuanMove = go(walkers.tuan, STEPS[4]!.tuan.approach, 0, [cartNow]); shuMove = go(walkers.shu, STEPS[4]!.shu.approach, 0, [cartNow]); return; }
    // he goes to the handle, she to his side; then they set off
    phase = "toCart"; const h = pusher(cartNow); tuanMove = go(walkers.tuan, h, cartNow.ry, [cartNow]);
    shuMove = null; clock = 0; const fx = Math.sin(cartNow.ry), fz = Math.cos(cartNow.ry);
    for (const [l, b] of PLACES) { const q: P2 = [h[0] + fz * l + fx * b, h[1] - fx * l + fz * b]; if (nav.hits(q[0], q[1], [])) continue; joinMove = go(walkers.shu, q, cartNow.ry, [cartNow, { x: h[0], z: h[1], w: 0.46, d: 0.46, ry: 0 }], 1.4); break; }
  };
  yield 0.99;
  arrive(0);

  let doorK = 0, drawer = 0;
  /** The trolley stands where the step wants it. */
  const stopHere = () => {
    const { tuan, shu } = walkers, g = STEPS[step]!;
    Object.assign(cartNow, g.cart); lead = LEAVE[step]!.lead; next = LEAVE[step]!.next; legs = null; joinMove = null; tuan.speed = 0;
    // at the shelves he keeps the trolley, at the till they unload it
    if (step === 3) { phase = "toSpot"; tuanMove = go(tuan, g.tuan.approach, g.tuan.facing, [cartNow]); } else { phase = "idle"; tuan.heading = g.tuan.facing; }
    if (!shuMove) shuMove = go(shu, g.shu.approach, g.shu.facing, step === 3 ? [cartNow] : [cartNow, { x: tuan.x, z: tuan.z, w: 0.46, d: 0.46, ry: 0 }]);
  };
  const update = (t: number, night: boolean) => {
    const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t; clock += dt;
    const { tuan, shu } = walkers, goal4 = STEPS[step]!;
    if (phase === "stroll") strollOn(dt);
    else if (phase === "toCart") { if (walk(tuan, tuanMove, dt)) tuan.action = "push"; if (tuanMove?.done && isAt(goal4.cart)) stopHere(); else if (tuanMove?.done && (!joinMove || joinMove.done || joinMove.rail.length - joinMove.s < 0.5 || clock > 4.5)) { phase = "push"; joinMove = null; const rail = route(step); legs = { rail, s: PUSH, speed: Math.min(1.75, Math.max(1.15, rail.length / 9)) }; } }
    else if (phase === "push" && legs) {
      const left = legs.rail.length - legs.s, v = legs.speed * Math.min(1, 0.25 + left * 1.2, 0.3 + (legs.s - PUSH) * 1.2); legs.s = Math.min(legs.rail.length, legs.s + v * dt);
      roll(legs.rail, legs.s); tuan.speed = v; rolled += v * dt;
      if (legs.s >= legs.rail.length - 1e-3) stopHere();
    }
    if (phase === "toCart" || phase === "push" || phase === "toSpot") {
      if (!shuMove && step < 4 && phase === "push" && clock > 0.7 && Math.hypot(shu.x - tuan.x, shu.z - tuan.z) > 6) shuMove = go(shu, goal4.shu.approach, goal4.shu.facing, [goal4.cart]);
      if (joinMove) { if (!joinMove.done && clock > 0.25 && (!tuanMove || tuanMove.rail.length - tuanMove.s < 0.35)) walk(shu, joinMove, dt, tuan); }
      else if (!shuMove) { if (clock > 0.5) beside(dt, Math.max(0.6, tuan.speed)); else shu.speed = 0; } else if (!shuMove.done) walk(shu, shuMove, dt, tuan);
    } else if (shuMove && !shuMove.done) walk(shu, shuMove, dt, tuan);
    // she squeezes in between trolley and till first, he keeps the handle until she is through
    if (phase === "toSpot" && step === 3 && shuMove && !shuMove.done && shuMove.rail.length - shuMove.s > 0.5) { tuan.action = "push"; tuan.speed = 0; }
    else if (phase === "toSpot") { tuan.action = null; if (walk(tuan, tuanMove, dt)) phase = "idle"; }
    if (step === 0 && phase === "idle" && (!shuMove || shuMove.done)) { phase = "stroll"; tuan.action = "push"; setOut(); }
    if (step === 3) till1(dt);
    // things that follow
    cart.position.set(cartNow.x, 0, cartNow.z); cart.rotation.y = cartNow.ry; cart.userData.animate?.(rolled, t); settle(dt);
    if (paid) act += dt; drawer += ((paid && step === 3 && act < 3.2 ? 1 : 0) - drawer) * Math.min(1, dt * 6);
    beltT += dt * (0.5 / beltSpeed) * running; pieces.checkout!.userData.animate?.(drawer > 0.02 ? 0.8 + drawer * 0.2 : running > 0.05 ? 0.6 : 0, beltT);
    const byDoor = [tuan, shu].some((w) => Math.abs(w.x - ENTRANCE_AT[0]) < 1.6 && Math.abs(w.z - ENTRANCE_AT[2]) < 1.7); doorK += ((byDoor ? 1 : 0) - doorK) * Math.min(1, dt * 4); door.userData.animate?.(doorK, t);
    if (bulbMat) bulbMat.emissiveIntensity = night ? 2.2 : 0.9;
  };
  update(0, false); last = NaN;

  const spots: Record<string, Anchor> = {};
  for (const s of STEPS) { spots[s.label] = s.tuan; spots[`${s.label}/小團`] = s.tuan; spots[`${s.label}/小鼠`] = s.shu; }
  Object.assign(spots, { "蔬菜水果區": anchors["produce/use-left"]!, "肉類海鮮區": anchors["meat/use-left"]!, "零食飲料麵包區": anchors["snacks/use-left"]!, "收銀付錢區": anchors["checkout/pay"]!, "購物推車": spot("購物推車", -2.95, 6.35, -PI / 2) });
  const box = (key: string, label: string, text: string, h?: number) => { const p = PLAN.find((q) => q.key === key)!, i = pieces[key]!.userData.piece; return { label, text, at: [p.x, (h ?? i.height) / 2, p.z] as V3, size: [i.footprint[0] + 0.2, h ?? i.height, i.footprint[1] + 0.3] as V3 }; };
  const VEG = "蔬菜水果區：蘋果香蕉葡萄胡蘿蔔西蘭花，挑新鮮的放推車", MEAT = "肉類海鮮區：牛排五花肉雞腿魚蝦，今晚加菜", SNACK = "零食飲料麵包區：薯片汽水牛奶麵包甜甜圈，拿一點";
  const hits = [box("produce", "蔬菜水果區", VEG), box("fruit", "蔬菜水果區", VEG), box("meat", "肉類海鮮區", MEAT), ...["snacks", "pantry", "fridge", "bread", "table"].map((k) => box(k, "零食飲料麵包區", SNACK)), box("checkout", "收銀付錢", "收銀付錢：掃碼結帳，裝袋回家補冰箱"), box("carts", "購物推車", "推一輛購物車，慢慢逛")];

  // what they are busy with is never cleared out of the way, even when it covers their knees
  for (const o of [cart as unknown as Piece, pieces.produce!, pieces.meat!, pieces.snacks!, pieces.checkout!]) o.userData.piece.height = Math.min(o.userData.piece.height, 0.5);
  const moved = (a: Anchor, x: number, z: number): Anchor => ({ ...a, at: [x, a.at[1], z], approach: [x, z] });
  const people: PlacePerson[] = [
    { kind: "cashier", at: moved(anchors["checkout/staff"]!, 6.66, 1.64), does: "收銀員：掃碼、收錢、裝袋" },
    { kind: "counterStaff", at: moved(anchors["meat/staff"]!, -0.62, -5.74), does: "肉類海鮮師傅：切肉、秤重" },
    { kind: "shopper", at: moved(anchors["pantry/use-right"]!, 1.25, 2.4), does: "拿果醬看標籤，再放回去" },
    { kind: "shopper", at: moved(anchors["table/use-right"]!, 7.36, -3.17), does: "挑可頌和甜甜圈" },
  ];
  return { group, size: [HALL.x1 - HALL.x0 + wall * 2, HALL.porch - z0 + wall], obstacles, spots, people, update, steps: STEPS, setStep, walkers, hits, anchors, nav,
    get step() { return step; }, get busy() { return phase !== "idle"; }, leads: (who) => phase === "stroll" || (who === "tuan" ? phase !== "idle" : phase !== "idle" ? !shuMove?.done : !!shuMove && !shuMove.done),
    get alone() { return alone; }, set alone(v) { alone = v; },
    get stroll() { return phase === "stroll" && walkRound ? strollNow(walkRound) : null; }, goods, drop, get cart() { return cartNow; }, inCart, get scanning() { return scan; }, get paid() { return paid; }, pay: () => { paid = true; act = 0; }, openFridge: (n, k) => (pieces.fridge!.userData as { openDoor?: (n: number, k: number) => void }).openDoor?.(n, k) };
}
export { basket };
