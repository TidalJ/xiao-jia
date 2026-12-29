import * as THREE from "three";
import type { buildPlace as buildMarket } from "./parts/market/place";
import { goNow, setOver } from "./once";
import { newDrive, WHO } from "./placesKit";
import { visitors, type CastNow, type Deed, type Extra, type RawPlace, type RoundsView, type Script, type Stop } from "./placesTypes";
import type { LimbTargets } from "./parts/characters/types";
import type { Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* The supermarket: they stroll round the shelves with the trolley, take */
/* things off the shelf with their own hands, look at them, put them    */
/* into the trolley, onto the belt and into the bag. All numbers in the  */
/* shop's axes.                                                          */
/* ------------------------------------------------------------------ */

const PI = Math.PI;
const E = PI / 2; // looking to +x
type P3 = [number, number, number];
type Side = "l" | "r";
const smooth = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };

/** The middle of the closed hand in the hand's own space (its right is the mirror image). */
const GRIP = 0.024;
/** Seconds after which the hand is on the thing. */
const TOUCH = 0.55;
/** Seconds from closing the hand, and from letting go, to the end of the movement. */
const AFTER = 0.25;
const LEFT = 0.5;

interface Arm {
  /** The product it is busy with, -1 = none. */
  k: number;
  held: boolean;
  /** Turned and moved against the hand, from the moment it was gripped. */
  rel: THREE.Matrix4;
  at: THREE.Vector3;
}
interface Job {
  kind: "" | "take" | "put";
  /** Seconds since the hands closed or opened; negative before. */
  done: number;
  arms: Record<Side, Arm>;
  root: THREE.Object3D | null;
  bones: Partial<Record<Side, THREE.Object3D>>;
}
const arm = (): Arm => ({ k: -1, held: false, rel: new THREE.Matrix4(), at: new THREE.Vector3() });
const job = (): Job => ({ kind: "", done: -1, arms: { l: arm(), r: arm() }, root: null, bones: {} });
const SIDES: readonly Side[] = ["l", "r"];

export function marketLife(raw: RawPlace, ox: number, oz: number): Extra {
  const p = raw as ReturnType<typeof buildMarket>;
  const out = { tuan: newDrive(), shu: newDrive() };
  const eyes = { tuan: new THREE.Vector3(), shu: new THREE.Vector3() };
  const grips: Record<Who, LimbTargets> = {
    tuan: { handL: new THREE.Vector3(), handR: new THREE.Vector3() }, shu: { handL: new THREE.Vector3(), handR: new THREE.Vector3() },
  };
  const steps = p.steps.map((s) => s.label);
  const stepOf: Record<string, string> = { "蔬菜水果區": "蔬菜水果", "肉類海鮮區": "肉零食", "零食飲料麵包區": "肉零食", "收銀付錢": "收銀付錢", "購物推車": "推車入場" };
  const no = (good: string) => p.goods.findIndex((g) => g.good === good);
  let rounds: RoundsView | null = null;
  let on = false;
  /** The step that takes them round the shelves. */
  let strolls = "";
  let clock = 0;
  const jobs: Record<Who, Job> = { tuan: job(), shu: job() };

  /* ---- hands ---- */
  const V = new THREE.Vector3();
  const W = new THREE.Vector3();
  const M = new THREE.Matrix4();
  const other = (who: Who): Who => (who === "tuan" ? "shu" : "tuan");
  const man = (who: Who) => visitors[WHO.indexOf(who)]!;
  /** The hand bone of one of the two, when they are in the same scene as the shop. */
  const bone = (who: Who, side: Side): THREE.Object3D | null => {
    const j = jobs[who];
    const scene = p.group.parent;
    if (!scene) return null;
    if (j.root?.parent !== scene) {
      j.root = scene.children.find((o) => o.name === who) ?? null;
      j.bones = {};
    }
    return (j.bones[side] ??= j.root?.getObjectByName(side === "r" ? "handR" : "handL")) ?? null;
  };
  /** Where a product is gripped, in world numbers. */
  const gripOf = (k: number, v: THREE.Vector3) => {
    const g = p.goods[k]!;
    g.node.updateMatrix();
    v.set(...g.grip).applyMatrix4(g.node.matrix);
    v.x += ox;
    v.z += oz;
    return v;
  };
  /** In front of the chest, on the way to `to`: there a thing is looked at. */
  const chest = (who: Who, to: THREE.Vector3, side: Side, v: THREE.Vector3) => {
    const m = man(who);
    const h = Math.atan2(to.x - m.x, to.z - m.z);
    const s = side === "l" ? 0.13 : jobs[who].arms.l.held ? -0.13 : -0.05;
    return v.set(m.x + Math.sin(h) * 0.31 + Math.cos(h) * s, 0.9 + Math.sin(clock * 1.7) * 0.012, m.z + Math.cos(h) * 0.31 - Math.sin(h) * s);
  };
  const hip = (who: Who, to: THREE.Vector3, side: Side, v: THREE.Vector3) => {
    const m = man(who);
    const h = Math.atan2(to.x - m.x, to.z - m.z);
    const s = side === "l" ? 0.2 : -0.2;
    return v.set(m.x + Math.sin(h) * 0.2 + Math.cos(h) * s, 0.72, m.z + Math.cos(h) * 0.2 - Math.sin(h) * s);
  };
  const points: Record<Who, Record<Side, THREE.Vector3>> = { tuan: { l: new THREE.Vector3(), r: new THREE.Vector3() }, shu: { l: new THREE.Vector3(), r: new THREE.Vector3() } };
  const goals: Record<Who, Record<Side, THREE.Vector3>> = { tuan: { l: new THREE.Vector3(), r: new THREE.Vector3() }, shu: { l: new THREE.Vector3(), r: new THREE.Vector3() } };
  /** The way of a hand: to the thing, and with it back to the chest; or from the chest to where it belongs, and back empty. */
  const path = (who: Who, side: Side) => (): THREE.Vector3 | null => {
    const j = jobs[who];
    const a = j.arms[side];
    if (a.k < 0 || !j.kind) return null;
    const t = rounds?.doing(who)?.t ?? 0;
    const to = goals[who][side];
    const v = points[who][side];
    if (j.done < 0) {
      if (j.kind === "take") hip(who, to, side, v);
      else chest(who, to, side, v);
      const k = smooth(t / TOUCH);
      v.lerp(to, k);
      v.y += Math.sin(k * PI) * 0.07;
      return v;
    }
    const k = smooth((j.done - 0.06) / 0.5);
    if (j.kind === "take") chest(who, to, side, W);
    else hip(who, to, side, W);
    return v.copy(to).lerp(W, k).setY(to.y + (W.y - to.y) * k + Math.sin(k * PI) * 0.05);
  };
  const hold = (who: Who, side: Side) => {
    const a = jobs[who].arms[side];
    const g = p.goods[a.k]!;
    const b = bone(who, side);
    p.goods[a.k]!.state = "hand";
    a.held = true;
    g.node.updateMatrix();
    a.rel.copy(g.node.matrix);
    if (!b) return;
    b.updateWorldMatrix(true, false);
    M.copy(b.matrixWorld).invert();
    a.rel.premultiply(p.group.matrixWorld).premultiply(M);
  };
  const letGo = (who: Who) => {
    for (const s of SIDES) jobs[who].arms[s].held = false;
    jobs[who].arms.l.k = jobs[who].arms.r.k = -1;
    jobs[who].kind = "";
  };
  /** What is in a hand is where the hand is. */
  const follow = (who: Who, side: Side) => {
    const a = jobs[who].arms[side];
    if (!a.held) return;
    const g = p.goods[a.k]!;
    if (g.state !== "hand") {
      a.held = false;
      return;
    }
    const b = bone(who, side);
    if (!b) {
      const v = jobs[who].kind ? points[who][side] : V.copy(man(who)).setY(0.62);
      g.node.position.set(v.x - ox - g.grip[0], v.y - g.grip[1], v.z - oz - g.grip[2]);
      return;
    }
    b.updateWorldMatrix(true, false);
    M.copy(p.group.matrixWorld).invert().multiply(b.matrixWorld).multiply(a.rel);
    M.decompose(g.node.position, g.node.quaternion, g.node.scale);
    // the hand closes round it: what was a little off at first slides into the palm
    V.set(...g.grip).applyMatrix4(a.rel);
    W.set(side === "r" ? -GRIP : GRIP, -0.058, 0.004).sub(V).multiplyScalar(0.12);
    a.rel.elements[12] += W.x;
    a.rel.elements[13] += W.y;
    a.rel.elements[14] += W.z;
  };
  /** Belt and bag places for what a hand lets go. */
  let target: Record<Who, { state: "cart" | "shelf" | "belt" | "bag"; z: number; x: Record<Side, number> }> = {
    tuan: { state: "cart", z: 0, x: { l: 0, r: 0 } }, shu: { state: "cart", z: 0, x: { l: 0, r: 0 } },
  };
  const hands = (dt: number) => {
    for (const who of WHO) {
      const j = jobs[who];
      const d = rounds?.doing(who);
      if (j.kind && d && (d.id === "take" || d.id === "put")) {
        if (j.done >= 0) j.done += dt;
        else {
          // on the thing: the hand itself has arrived, or it had time enough
          let there = d.t > TOUCH;
          for (const s of SIDES) {
            const b = j.arms[s].k < 0 ? null : bone(who, s);
            if (b && d.t < 1.1 && b.getWorldPosition(V).distanceTo(goals[who][s]) > 0.12) there = false;
          }
          if (there) {
            j.done = 0;
            for (const s of SIDES) {
              const a = j.arms[s];
              if (a.k < 0) continue;
              if (j.kind === "take") hold(who, s);
              else {
                p.drop(a.k, target[who].state, target[who].x[s], target[who].z);
                a.held = false;
              }
            }
          }
        }
      }
      follow(who, "r");
      follow(who, "l");
    }
  };

  /* ---- what the scripts are made of ---- */
  const claim = (who: Who, r: number, l = -1) => {
    const j = jobs[who];
    if (r < 0) return false;
    j.kind = "take";
    j.done = -1;
    j.arms.r.k = r;
    j.arms.l.k = l;
    gripOf(r, goals[who].r);
    if (l >= 0) gripOf(l, goals[who].l);
    return true;
  };
  const holding = (who: Who) => jobs[who].arms.r.held || jobs[who].arms.l.held;
  const finished = (who: Who, after = AFTER) => () => jobs[who].done > after;
  const lookAt = (who: Who) => () => (jobs[who].arms.r.k >= 0 || jobs[who].arms.l.k >= 0 ? points[who][jobs[who].arms.r.k >= 0 ? "r" : "l"] : null);
  const both = (who: Who) => ({ l: path(who, "l"), r: path(who, "r") });
  const take = (who: Who, pick: () => boolean, facing?: number): Deed =>
    ({ id: "take", action: "pickUp", seconds: 2.2, grab: both(who), look: lookAt(who), until: finished(who), when: pick, facing });
  const put = (who: Who, aim: () => void, facing?: number): Deed => ({
    id: "put", action: "putDown", seconds: 2.2, grab: both(who), look: lookAt(who), until: finished(who, LEFT), facing,
    when: () => {
      const j = jobs[who];
      if (!holding(who)) return false;
      j.kind = "put";
      j.done = -1;
      for (const s of SIDES) if (!j.arms[s].held) j.arms[s].k = -1;
      aim();
      return true;
    },
  });
  /** Still in the hands in front of the chest: read the label, weigh it. An action of its own, so that the arm comes down softly after it. */
  const inspect = (who: Who, seconds: number, more: Partial<Deed> = {}): Deed =>
    ({ id: "inspect", action: "press", seconds, grab: { l: kept(who, "l"), r: kept(who, "r") }, look: lookAt(who), when: () => holding(who), ...more });
  const kept = (who: Who, side: Side) => () => {
    const a = jobs[who].arms[side];
    if (!a.held) return null;
    if (rounds?.doing(who)?.id === "show") return chest(who, man(other(who)), side, points[who][side]);
    return chest(who, goals[who][side], side, points[who][side]);
  };
  const show = (who: Who, seconds: number): Deed => inspect(who, seconds, { id: "show", action: "talk", look: "mate", facing: "mate" });
  const bearing = (who: Who) => { const a = man(who), b = man(other(who)); return Math.atan2(b.x - a.x, b.z - a.z); };
  const apart = () => man("tuan").distanceTo(man("shu"));
  /** Turned to each other; it ends when the other one walks off. */
  const chat = (who: Who, seconds: number, action: Deed["action"] = "talk"): Deed => {
    let from = 0;
    return {
      id: "chat", action, seconds, look: "mate", facing: "mate",
      when: () => { from = bearing(who); return apart() < 2.6; },
      until: () => apart() > 2.6 || Math.abs(Math.atan2(Math.sin(bearing(who) - from), Math.cos(bearing(who) - from))) > 0.6,
    };
  };
  /** Over the trolley, as near to the thing's place as the arm reaches. */
  const overCart = (who: Who, x: number, z: number, y = 0.62) => () => {
    target[who].state = "cart";
    for (const s of SIDES) {
      const v = p.inCart([x + (s === "l" ? 0.1 : 0), y, z], goals[who][s]);
      v.x += ox;
      v.z += oz;
    }
  };
  const back = (who: Who) => () => {
    target[who].state = "shelf";
    const k = jobs[who].arms.r.k;
    if (k < 0) return;
    const g = p.goods[k]!;
    V.set(...g.grip).applyMatrix4(home[k]!);
    goals[who].r.set(V.x + ox, V.y + 0.01, V.z + oz);
  };
  const home = p.goods.map((g) => { g.node.updateMatrix(); return g.node.matrix.clone(); });
  const shelf = (k: number) => () => p.goods[k]!.state === "shelf";
  const spotOf = (k: number, dy = 0): P3 => { const e = home[k]!.elements; return [e[12]!, e[13]! + dy, e[14]!]; };
  const bar = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  const handle = (side: Side) => () => {
    const v = p.inCart([side === "l" ? 0.16 : -0.16, 0.885, -0.494], bar[side]);
    v.x += ox;
    v.z += oz;
    return v;
  };
  const rail = { l: handle("l"), r: handle("r") };
  const inTrolley = (() => { const v = new THREE.Vector3(); return () => { p.inCart([0, 0.35, 0], v); v.x += ox; v.z += oz; return v; }; })();

  const [onion, carrot, apple, cabbage] = ["onion", "carrot", "apple", "cabbage"].map(no) as [number, number, number, number];
  const [steak, drumsticks, chipsA, chipsB, cookies] = ["steak", "drumsticks", "chipsYellow", "chipsGreen", "cookies"].map(no) as [number, number, number, number, number];
  const one = (who: Who, k: number) => () => p.goods[k]!.state === "shelf" && claim(who, k);

  /* ---- 蔬菜水果 ---- */
  const PUSHER: P3 = [-3.45, 0, 1.32];
  const atCart1 = { at: [-4.1, 0.3] as [number, number], facing: E };
  const vegShu: Stop[] = [
    { at: [-4.42, 0.12], facing: PI, when: shelf(onion), do: [
      { id: "choose", action: null, seconds: 1.6, look: spotOf(onion) },
      { id: "ask", action: "talk", seconds: 2.4, look: "mate", facing: PI - 0.55 },
      take("shu", one("shu", onion)), inspect("shu", 1.8),
    ] },
    { ...atCart1, when: () => holding("shu"), do: [put("shu", overCart("shu", 0.13, 0.12)), chat("shu", 2.2)] },
    { at: [-4.98, 0.12], facing: PI, when: shelf(carrot), do: [{ id: "choose", action: null, seconds: 1.4, look: spotOf(carrot) }, take("shu", one("shu", carrot)), inspect("shu", 2)] },
    { ...atCart1, when: () => holding("shu"), do: [put("shu", overCart("shu", 0.13, 0.05)), { id: "list", action: "phone", seconds: 3.2 }] },
    { at: [-6.12, 0.12], facing: PI, do: [
      { id: "choose", action: null, seconds: 1.6, look: spotOf(cabbage) }, take("shu", one("shu", cabbage)), inspect("shu", 2.2), show("shu", 2.8), put("shu", back("shu"), PI),
    ] },
    { at: [-4.98, 0.12], facing: PI, do: [
      { id: "choose", action: null, seconds: 2.4, look: [-5.2, 0.9, -0.7] }, { id: "list", action: "phone", seconds: 3.6 }, { id: "choose", action: null, seconds: 2, look: [-4.4, 0.95, -0.7] },
    ] },
    { ...atCart1, do: [{ id: "count", action: null, seconds: 1.8, look: inTrolley }, chat("shu", 3.2), chat("shu", 2, null)] },
  ];
  const keep = (seconds: number, look: Deed["look"], talk = false): Deed => ({ id: "handle", action: talk ? "talk" : "push", seconds, grab: rail, look });
  const vegTuan: Stop[] = [
    { at: [PUSHER[0], PUSHER[2]], facing: PI, do: [keep(3.4, spotOf(onion)), keep(2.8, "mate", true), keep(1.6, spotOf(apple))] },
    { at: [-7.06, 0.12], facing: PI, when: shelf(apple), do: [{ id: "choose", action: null, seconds: 1.5, look: spotOf(apple) }, take("tuan", one("tuan", apple)), inspect("tuan", 2.4)] },
    { at: [PUSHER[0], PUSHER[2]], facing: PI, when: () => holding("tuan"), do: [put("tuan", overCart("tuan", -0.08, -0.2, 0.95))] },
    { at: [PUSHER[0], PUSHER[2]], facing: PI, do: [keep(3.6, "mate"), keep(3, "mate", true), keep(2.6, inTrolley), keep(3, [-4.4, 0.9, -0.7])] },
    // knocks on a melon: ripe?
    { at: [-6.84, 1.86], facing: 0, do: [
      { id: "melon", action: null, seconds: 1.4, look: [-6.88, 0.7, 2.5] }, { id: "melon", action: "press", seconds: 3, grab: { r: [-6.8, 0.79, 2.42] }, look: [-6.88, 0.7, 2.5] },
      { id: "call", action: "talk", seconds: 2.6, look: "mate", facing: "mate" },
    ] },
  ];

  /* ---- 肉零食 ---- */
  const H2: [number, number] = [-1.22, -3.12];
  const butcher: P3 = [-0.62, 1.2, -5.74];
  const nearShelf = { at: [-0.12, -2.47] as [number, number], facing: PI };
  const meatTuan: Stop[] = [
    { at: H2, facing: E, do: [keep(1.6, butcher), { ...keep(2.4, butcher, true), facing: E + 0.4 }] },
    { at: [-1.96, -4.04], facing: PI, when: shelf(steak), do: [
      { id: "order", action: "talk", seconds: 2.4, look: butcher, facing: PI - 0.45 }, { id: "choose", action: null, seconds: 1.3, look: spotOf(steak) }, take("tuan", one("tuan", steak)), inspect("tuan", 1.8),
    ] },
    { at: H2, facing: E, when: () => holding("tuan"), do: [put("tuan", overCart("tuan", 0, -0.2, 0.96)), keep(2.2, "mate", true)] },
    { at: [-1.54, -4.04], facing: PI, when: shelf(drumsticks), do: [{ id: "choose", action: null, seconds: 1.2, look: spotOf(drumsticks) }, take("tuan", one("tuan", drumsticks)), inspect("tuan", 1.6)] },
    { at: H2, facing: E, when: () => holding("tuan"), do: [put("tuan", overCart("tuan", 0, -0.2, 0.96))] },
    { at: H2, facing: E, do: [keep(3, "mate"), keep(3, "mate", true), keep(2.4, inTrolley)] },
    { at: [-1.2, -4.04], facing: PI, do: [
      { id: "order", action: "talk", seconds: 3, look: butcher, facing: PI - 0.3 }, { id: "listen", action: null, seconds: 2.6, look: butcher, facing: PI - 0.3 }, { id: "choose", action: null, seconds: 2, look: [-0.9, 0.7, -4.6] },
    ] },
  ];
  const meatShu: Stop[] = [
    { at: [0.39, -1.98], facing: 0, when: shelf(chipsA), do: [{ id: "choose", action: null, seconds: 1.8, look: spotOf(chipsA, 0.15) }, take("shu", one("shu", chipsA)), inspect("shu", 2)] },
    { ...nearShelf, when: () => holding("shu"), do: [put("shu", overCart("shu", -0.12, 0.3)), chat("shu", 2.4)] },
    { at: [1.09, -1.98], facing: 0, when: shelf(chipsB), do: [{ id: "choose", action: null, seconds: 1.3, look: spotOf(chipsB, 0.15) }, take("shu", one("shu", chipsB)), inspect("shu", 1.8)] },
    { ...nearShelf, when: () => holding("shu"), do: [put("shu", overCart("shu", -0.12, 0.3))] },
    { at: [0.42, -1.98], facing: 0, do: [{ id: "choose", action: null, seconds: 1.6, look: spotOf(cookies) }, take("shu", one("shu", cookies)), inspect("shu", 2.2), show("shu", 2.8), put("shu", back("shu"), 0)] },
    { at: [1.3, -1.98], facing: 0, do: [{ id: "choose", action: null, seconds: 2.4, look: [1.5, 0.9, -1.4] }, { id: "list", action: "phone", seconds: 3.6 }] },
    { ...nearShelf, do: [{ id: "count", action: null, seconds: 1.8, look: inTrolley }, chat("shu", 3)] },
  ];

  /* ---- 收銀付錢 ---- */
  const cashier: P3 = [6.66, 1.18, 1.64];
  const TILL = [6.75, 2.3] as const;
  const BELT_Z = 2.5;
  const inCart = (k: number) => p.goods[k]!.state === "cart";
  /** One or two at once out of the trolley. */
  const unload = (who: Who, r: number, l = -1) => () => (inCart(r) ? claim(who, r, l >= 0 && inCart(l) ? l : -1) : l >= 0 && inCart(l) && claim(who, l));
  const onBelt = (who: Who, x: number) => () => {
    target[who].state = "belt";
    target[who].z = BELT_Z;
    for (const s of SIDES) {
      const k = jobs[who].arms[s].k;
      target[who].x[s] = x + (s === "r" ? 0.13 : -0.13);
      goals[who][s].set(target[who].x[s] + ox, 0.79 + (k < 0 ? 0 : p.goods[k]!.grip[1]), BELT_Z + oz);
    }
  };
  const bagMouth: P3 = [8.11, 1.02, 2.4];
  const intoBag = (who: Who) => () => {
    target[who].state = "bag";
    for (const s of SIDES) {
      const k = jobs[who].arms[s].k;
      goals[who][s].set(bagMouth[0] + ox + (s === "r" ? 0.05 : -0.06), 0.98 + (k < 0 ? 0 : p.goods[k]!.grip[1] * 0.8), bagMouth[2] + oz);
    }
  };
  const some = (state: string) => p.goods.some((g) => g.state === state);
  const packed = () => !p.goods.some((g) => g.step > 0 && !g.browse && g.state !== "bag");
  const fromBay = (who: Who) => () => {
    let r = -1;
    let l = -1;
    p.goods.forEach((g, k) => {
      if (g.state !== "bay") return;
      if (r < 0) r = k;
      else if (l < 0 && g.grip[2] < 0.1 && p.goods[r]!.grip[2] < 0.1) l = k;
    });
    // each hand takes what lies on its side: looking to -z the right hand is at +x
    if (l >= 0 && p.goods[l]!.node.position.x > p.goods[r]!.node.position.x) [l, r] = [r, l];
    return claim(who, r, l);
  };
  const greet: Deed = { id: "greet", action: "talk", seconds: 2, look: cashier, facing: PI - 0.5 };
  const pack: Deed[] = Array.from({ length: 7 }, (): Deed[] => [
    { id: "wait", action: null, seconds: 7, look: () => (p.scanning >= 0 ? scanned() : null), until: () => some("bay") || packed(), when: () => !some("bay") && !packed() },
    take("shu", fromBay("shu"), PI), put("shu", intoBag("shu"), PI),
  ]).flat();
  const seen = new THREE.Vector3();
  const scanned = () => { const q = p.goods[Math.max(0, p.scanning)]!.node.position; return seen.set(q.x + ox, q.y, q.z + oz); };
  const between: P3 = [7.66, 0.86, 3.03];
  let given = false;
  const tillShu: Stop[] = [
    { at: [5.55, 3.14], facing: 0, do: [
      { id: "wait", action: null, seconds: 9, look: "mate", until: () => !p.leads("tuan"), when: () => p.leads("tuan") },
      take("shu", unload("shu", chipsA, chipsB), 0), put("shu", onBelt("shu", 5.72), PI),
      take("shu", unload("shu", onion), 0), put("shu", onBelt("shu", 5.6), PI),
    ] },
    { at: [7.98, 3.06], facing: PI, when: () => !given, do: [greet, ...pack,
      { id: "lift", action: "pickUp", seconds: 1.5, hand: [8.08, 1.03, 2.5], when: packed, carry: "bag" },
      { id: "hold", action: null, seconds: 12, look: "mate", facing: -E, until: () => rounds?.by("ready") === "tuan", when: packed },
      { id: "give", action: "putDown", seconds: 1.5, hand: between, look: "mate", facing: -E, carry: null, when: () => packed() },
    ] },
    { at: [7.98, 3.06], facing: PI, do: [
      { id: "bill", action: "phone", seconds: 3.6 }, { id: "chat", action: "talk", seconds: 3, look: "mate", facing: "mate" }, { id: "bye", action: "wave", seconds: 2.4, look: cashier, facing: PI + 0.6 }, { id: "chat", action: null, seconds: 2.4, look: "mate", facing: "mate" },
    ] },
  ];
  const tillTuan: Stop[] = [
    { at: [4.95, 3.14], facing: 0, do: [
      take("tuan", unload("tuan", steak, drumsticks), 0), put("tuan", onBelt("tuan", 5.22), PI),
      take("tuan", unload("tuan", apple, carrot), 0), put("tuan", onBelt("tuan", 5.22), PI),
    ] },
    { at: [7.22, 3.05], facing: PI, when: () => !given, do: [
      { ...greet, facing: PI + 0.35 },
      { id: "watch", action: null, seconds: 30, look: () => (p.scanning >= 0 ? scanned() : null), until: () => !some("belt") && !some("scan") && !some("cart"), when: () => some("belt") || some("scan") },
      { id: "pay", action: "press", seconds: 2.8, hand: [7.25, 0.98, 2.68], facing: PI, look: [7.25, 0.95, 2.68] },
      { id: "thanks", action: "talk", seconds: 2.4, look: cashier, facing: PI + 0.35, face: "smile" },
      { id: "chat", action: "talk", seconds: 2.6, look: "mate", facing: "mate", when: () => !packed() },
      { id: "watch", action: null, seconds: 2.4, look: [7.95, 0.9, 2.4], facing: PI - 0.7, when: () => !packed() },
      { id: "chat", action: "talk", seconds: 2.4, look: cashier, facing: PI + 0.35, when: () => !packed() },
      { id: "ready", action: null, seconds: 14, look: "mate", facing: E, until: () => rounds?.by("give") === "shu" },
      { id: "get", action: "pickUp", seconds: 1.5, hand: between, look: "mate", facing: E, carry: "bag", when: () => { given = true; return true; } },
    ] },
    { at: [7.22, 3.05], facing: PI, do: [
      { id: "chat", action: "talk", seconds: 3, look: "mate", facing: "mate" }, { id: "chat", action: null, seconds: 2.6, look: "mate", facing: "mate" }, { id: "bye", action: "wave", seconds: 2.2, look: cashier, facing: PI + 0.35 }, { id: "chat", action: null, seconds: 2.4, look: [8.3, 1.2, 5.5], facing: E + 0.6 },
    ] },
  ];
  void TILL;
  const bags = (deeds: Deed[], x: number): Script => ({ stops: [{ at: [x, 8.75], facing: 0, do: deeds }] });
  const scripts: Record<string, Script> = {
    // what is on the list goes into the trolley, then on to the next shelf
    "蔬菜水果.shu": { stops: vegShu.slice(0, 4) }, "蔬菜水果.tuan": { stops: vegTuan.slice(0, 4) },
    "肉零食.shu": { stops: meatShu.slice(0, 4) }, "肉零食.tuan": { stops: meatTuan.slice(0, 5) },
    "收銀付錢.shu": { stops: tillShu, loop: 2 }, "收銀付錢.tuan": { stops: tillTuan, loop: 2 },
    "回家補貨.tuan": bags([{ action: null, seconds: 3, carry: "bag", look: "mate", facing: 0.5 }, { action: "talk", seconds: 3, look: "mate", facing: "mate" }, { action: null, seconds: 2.4, look: [1.2, 1.1, 14] }], 1.0),
    "回家補貨.shu": bags([{ action: "talk", seconds: 3, look: "mate", facing: "mate" }, { action: "phone", seconds: 3.4 }, { action: null, seconds: 2.4, look: "mate", facing: -0.5 }], 1.85),
  };

  /* ---- the others ---- */
  const cast: CastNow[] = [{}, {}, {}, {}];
  const mitts: LimbTargets[] = cast.map(() => ({}));
  const mitt = cast.map(() => new THREE.Vector3());
  const gaze = cast.map(() => new THREE.Vector3());
  const face = new THREE.Vector3();
  /** The nearer of the two, when closer than `d` to a point. */
  const guest = (x: number, z: number, d: number): THREE.Vector3 | null => {
    let best: THREE.Vector3 | null = null;
    for (const v of visitors) {
      const e = Math.hypot(v.x - ox - x, v.z - oz - z);
      if (e < d) { d = e; best = v; }
    }
    return best && face.set(best.x, best.y + 1.15, best.z);
  };
  const reset = (i: number): CastNow => {
    const n = cast[i]!;
    n.action = null; n.hand = null; n.targets = null; n.look = undefined; n.heading = undefined; n.carry = null; n.intensity = 1; n.face = null;
    return n;
  };
  let since = 0;
  const cashierNow = (t: number): CastNow => {
    const n = reset(0);
    const a = rounds?.doing("tuan");
    const b = rounds?.doing("shu");
    if (p.scanning >= 0) {
      const k = p.scanning;
      gripOf(k, mitt[0]!);
      mitts[0]!.handR = mitt[0]!;
      n.targets = mitts[0]!;
      n.action = "pickUp";
      n.look = mitt[0]!;
      n.heading = Math.atan2(mitt[0]!.x - ox - 6.66, 0.9);
      return n;
    }
    if (a?.id === "pay" || (a?.id === "thanks" && a.t < 1)) {
      n.action = "press"; // the keys of the till, then the bill
      n.hand = mitt[0]!.set(7.24 + ox, 1.02, 1.98 + oz);
      n.look = a.t > 1.4 ? guest(6.66, 1.64, 3) : mitt[0]!;
      n.heading = 1.0;
      return n;
    }
    const near = guest(6.66, 1.64, 2.9);
    if (!near) since = t;
    if (near) {
      const s = t - since;
      n.heading = Math.max(-0.9, Math.min(0.9, Math.atan2(near.x - ox - 6.66, near.z - oz - 1.64)));
      n.look = near;
      n.action = s < 2.4 ? "wave" : a?.id === "greet" || b?.id === "greet" || a?.id === "thanks" || (s % 9 > 5.5) ? "talk" : null;
      n.face = "smile";
      return n;
    }
    // nobody there: tidies the belt and the till
    const u = t % 15;
    if (u < 6) { n.action = "wipe"; n.hand = mitt[0]!.set(6.5 + ox, 0.8, 2.1 + oz); n.heading = -0.3; }
    else if (u < 10) { n.action = "press"; n.hand = mitt[0]!.set(7.24 + ox, 1.02, 1.98 + oz); n.heading = 1.0; }
    else n.heading = 0;
    return n;
  };
  const butcherNow = (t: number): CastNow => {
    const n = reset(1);
    const a = rounds?.doing("tuan");
    const near = guest(-0.62, -5.74, 2.9);
    if (near && (a?.id === "order" || a?.id === "listen" || p.step === 2 && t % 14 < 3)) {
      n.look = near;
      n.heading = Math.max(-0.9, Math.min(0.9, Math.atan2(near.x - ox + 0.62, near.z - oz + 5.74)));
      n.action = a?.id === "listen" ? "talk" : null;
      n.face = "smile";
      return n;
    }
    n.action = "chop";
    n.hand = mitt[1]!.set(-0.42 + ox, 0.9, -5.28 + oz);
    n.look = mitt[1]!;
    n.heading = 0.3;
    return n;
  };
  /** Takes something, reads what it says, puts it back, looks at the rest of the shelf. */
  const held = [arm(), arm()];
  const lent = [no("jamPurple"), no("croissant")];
  const ROUND = 15;
  const shopperNow = (i: number, t: number): CastNow => {
    const n = reset(i);
    const q = raw.people[i]!.at;
    const a = held[i - 2]!;
    const k = lent[i - 2]!;
    const u = (t + i * 5) % ROUND;
    const g = p.goods[k]!;
    V.set(...g.grip).applyMatrix4(home[k]!);
    const x = q.at[0], z = q.at[2], v = mitt[i]!;
    const cx = x + ox + 0.04, cz = z + oz - 0.3;
    const reach = u < 0.65 ? smooth(u / 0.5) : u < 6 ? 1 - smooth((u - 0.65) / 0.55) : smooth((u - 6) / 0.5);
    const taken = u >= 0.58 && u < 6.6;
    if (u < 8) {
      v.set(cx, 0.88 + Math.sin(t * 1.6) * 0.012, cz);
      if (u < 0.65) v.set(x + ox + 0.2, 0.74, z + oz - 0.16);
      v.lerp(W.set(V.x + ox, V.y, V.z + oz), reach);
      mitts[i]!.handR = v;
      n.targets = mitts[i]!;
      n.action = u < 0.8 ? "pickUp" : u > 6 ? "putDown" : "press";
      n.look = v;
    } else if (u < 11) n.look = gaze[i]!.set(x + ox - 0.5, i === 2 ? 0.95 : 0.9, z + oz - 0.7);
    else n.action = "phone";
    a.k = taken ? k : -1;
    return n;
  };
  const folk: (THREE.Object3D | undefined)[] = [];
  /** What the shoppers hold follows their hand. */
  const carryAlong = () => {
    for (let i = 0; i < 2; i++) {
      const a = held[i]!;
      const k = lent[i]!;
      const g = p.goods[k]!;
      if (a.k < 0) {
        if (a.held) { a.held = false; p.drop(k, "shelf"); }
        continue;
      }
      const at = raw.people[i + 2]!.at.at;
      const hand = (folk[i] ??= p.group.children.find((o) => Math.hypot(o.position.x - at[0], o.position.z - at[2]) < 0.02 && !!o.getObjectByName("handR"))?.getObjectByName("handR"));
      if (!hand) { a.k = -1; continue; }
      hand.updateWorldMatrix(true, false);
      if (!a.held) {
        a.held = true;
        g.state = "hand";
        g.node.updateMatrix();
        a.rel.copy(g.node.matrix).premultiply(p.group.matrixWorld).premultiply(M.copy(hand.matrixWorld).invert());
      }
      M.copy(p.group.matrixWorld).invert().multiply(hand.matrixWorld).multiply(a.rel).decompose(g.node.position, g.node.quaternion, g.node.scale);
      V.set(...g.grip).applyMatrix4(a.rel);
      W.set(-GRIP, -0.058, 0.004).sub(V).multiplyScalar(0.12);
      a.rel.elements[12] += W.x;
      a.rel.elements[13] += W.y;
      a.rel.elements[14] += W.z;
    }
  };

  const met = { tuan: false, shu: false };
  /** One round past the shelves with its five stops, then they stand there and the trolley with them. */
  const STOPS = 5;
  const round = { n: 0, rest: 0, over: false, go: -1 };
  const afresh = () => { round.n = round.rest = 0; round.over = false; round.go = goNow(); };
  let last = NaN;
  return {
    scripts,
    meet(r) { rounds = r; },
    taps: p.hits.map((q) => ({ label: q.label, line: q.text, step: stepOf[q.label], box: [...q.at, ...q.size] })),
    begin(step, now) {
      strolls = step ?? "";
      const i = step === "main" || step === "entry" ? 0 : steps.indexOf(step ?? "");
      on = i >= 0 && step !== "entry";
      given = false;
      if (i < 0) return;
      // at the door: the trolley waits for them inside
      now ||= !on;
      // they go on from where they are, not from where the shop saw them last
      if (!now) WHO.forEach((who, n) => {
        const v = visitors[n]!;
        if (p.leads(who) || Math.abs(v.x - ox) > 14 || Math.abs(v.z - oz) > 12) return;
        p.walkers[who].x = v.x - ox;
        p.walkers[who].z = v.z - oz;
      });
      letGo("tuan");
      letGo("shu");
      p.setStep(i, now);
      met.tuan = met.shu = false;
      p.alone = i === 0 && p.stroll !== null;
      afresh();
    },
    update(t, night) {
      const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      clock = t;
      p.update(t, night);
      hands(dt);
      carryAlong();
      if (rounds?.by("pay") === "tuan" && !p.paid && rounds.doing("tuan")!.t > 1.2) p.pay();
    },
    cast: (i, t) => (i === 0 ? cashierNow(t) : i === 1 ? butcherNow(t) : shopperNow(i, t)),
    drive(who) {
      if (!on || !p.leads(who)) return null;
      const w = p.walkers[who];
      if (round.over && round.go !== goNow()) {
        afresh();
        p.alone = false;
      }
      if (round.over) {
        p.alone = true; // nobody pushes: it stands still
      } else if (p.alone) {
        // they walk up to the trolley first
        const v = man(who);
        met[who] ||= Math.hypot(v.x - ox - w.x, v.z - oz - w.z) < 0.25;
        p.alone = !(met.tuan && met.shu);
        if (!met[who]) return null;
      }
      const d = out[who];
      const mate = p.walkers[other(who)];
      const s = p.stroll;
      d.x = w.x + ox;
      d.z = w.z + oz;
      d.heading = w.heading;
      d.speed = w.speed;
      d.there = false;
      d.targets = null;
      d.look = null;
      d.action = null;
      const look = eyes[who];
      if (round.over) {
        d.speed = 0;
        d.there = true;
        return d;
      }
      if (s && who === "tuan") {
        if (s.rest < round.rest) round.n++;
        round.rest = s.rest;
        if (round.n >= STOPS) {
          round.over = true;
          for (const q of WHO) setOver(q, rounds?.place ? `${rounds.place}/${strolls}` : null);
        }
      }
      if (w.action === "push") {
        d.action = "push";
        (grips[who].handL as THREE.Vector3).copy(rail.l());
        (grips[who].handR as THREE.Vector3).copy(rail.r());
        d.targets = grips[who];
      }
      if (!s) return d;
      // the slow round: she shows him the shelves, reads the list, they talk
      const u = s.rest;
      if (u > 0.3) {
        d.there = true;
        if (who === "shu") {
          d.action = u < 2.6 ? null : u < 5.6 ? "phone" : "talk";
          d.look = u < 2.6 ? look.set(s.look[0] + ox, s.look[1], s.look[2] + oz) : u < 5.6 ? null : look.set(mate.x + ox, 1.16, mate.z + oz);
        } else d.look = u < 3.2 ? look.set(s.look[0] + ox, s.look[1], s.look[2] + oz) : look.set(mate.x + ox, 1.16, mate.z + oz);
        return d;
      }
      const c = (clock + (who === "shu" ? 0 : 1.2)) % 8;
      if (c < 3.4) {
        d.look = look.set(mate.x + ox, 1.16, mate.z + oz);
        if (who === "shu") d.action = "talk";
      }
      return d;
    },
  };
}
