/* ------------------------------------------------------------------ */
/* Ambient Moments particle FX & Influencer FanActor encounter        */
/* (extracted from actors.ts).                                        */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import { pickLine } from "../app/homeConstants";
import type { CatActor } from "../catActor";
import type { AreaId } from "../journey";
import { Mover, pathLength, type Body } from "../mover";
import { buildExtra } from "../parts/characters/extras";
import type { PersonAction, PersonCharacter } from "../parts/characters/types";
import { effectsLayer, type Effect, type EffectPool } from "../parts/effects/effects";
import type { Point } from "../plan";
import type { Who } from "../sceneTypes";
import { isInfluencer } from "../xhs";
import type { World } from "./world";

const TAU = Math.PI * 2;
const HEARTS = { n: 3, size: 0.062, spread: 0.26, height: 0.42 };
const SLEEPY = { size: 0.045, height: 0.3, color: "terracotta" as const };
const TWINKLE = { box: [0.75, 1.3, 0.75] as [number, number, number], n: 10, size: 0.075, once: true };

/** Hearts while libie is stroked, a sleepy z over her basket, a twinkle on new clothes. */
export class Moments {
  private readonly layer: EffectPool;
  private readonly head = new THREE.Object3D();
  private hearts: Effect | null = null;
  private sleepy: Effect | null = null;
  private t = 0;

  constructor(root: THREE.Object3D) {
    this.layer = effectsLayer(root);
    const cellar = new THREE.Vector3(0, -40, 0);
    for (const e of [
      this.layer.play("hearts", cellar, HEARTS),
      this.layer.play("zzz", cellar, SLEEPY),
      this.layer.play("sparkles", cellar, TWINKLE),
    ]) e.stop();
  }

  twinkle(root: THREE.Object3D): void { this.layer.play("sparkles", root, TWINKLE); }

  update(dt: number, cat: CatActor): void {
    this.t += dt;
    cat.char.headTop(this.head.position);
    this.head.updateMatrixWorld(true);
    if (cat.purring !== (this.hearts !== null)) {
      if (this.hearts) { this.hearts.stop(); this.hearts = null; } else this.hearts = this.layer.play("hearts", this.head, HEARTS);
    }
    if (cat.dozing !== (this.sleepy !== null)) {
      if (this.sleepy) { this.sleepy.stop(); this.sleepy = null; } else this.sleepy = this.layer.play("zzz", this.head, SLEEPY);
    }
    this.layer.update(this.t);
  }
}

export interface FanTalkDetail {
  speaker: string; line: string; who: Who; kind: "talk" | "sign" | "photo"; place: string; pitch?: number; fan?: boolean;
}

export interface FanTarget {
  readonly who: Who;
  readonly area: AreaId;
  readonly arrived: boolean;
  readonly pos: THREE.Vector3;
  readonly char: PersonCharacter;
  fanFace: { x: number; z: number } | null;
}

const fanSay = (detail: FanTalkDetail): void => {
  try { window.dispatchEvent(new CustomEvent("fan-talk", { detail })); } catch { /* no window in tests */ }
};

const FAN_NAMES: Record<"shu" | "tuan", string[]> = {
  shu: ["粉絲小美", "粉絲阿欣", "粉絲小雅", "粉絲婷婷", "粉絲小雯", "粉絲阿May", "粉絲小琪", "粉絲阿玲"],
  tuan: ["粉絲阿強", "粉絲小明", "粉絲阿傑", "粉絲大偉", "粉絲阿豪", "粉絲小宇", "粉絲阿斌", "粉絲子豪"],
};
const FAN_HELLO = [
  "{name}！真的是你！我天天刷你的小紅書，libie 太可愛了！",
  "哇，{name}！沒想到在這裡遇見你，我關注你好久了！",
  "{name}你好！你的筆記我每篇都點讚，今天太幸運了！",
  "天啊是{name}本人！你和小團（小鼠）的日常太甜了！",
  "{name}！我剛還在看你的筆記，轉頭就遇見真人了！",
];
const FAN_SIGN = [
  "可以幫我簽個名嗎？我帶了本子！",
  "能簽個名嗎？就簽在這一頁，謝謝！",
  "我可以要一個簽名嗎？回去要裱起來！",
  "拜託拜託，幫我簽個名好不好？",
];
const FAN_PHOTO = [
  "再一起拍張合照好不好？茄子！",
  "可以合照一張嗎？我發小紅書 tag 你！",
  "我們站一起拍一張吧，三、二、一！",
  "合照合照！我要發給朋友們羨慕一下！",
];
const FAN_BYE = [
  "謝謝{name}！我會一直關注你的！",
  "太開心了，祝{name}和 libie 天天開心！",
  "謝謝你，回去我就把合照發出來！",
  "拜拜{name}，期待你的新筆記！",
];
const FAN_REPLY: Record<Who, string[]> = {
  shu: ["你好呀，謝謝你喜歡我們和 libie，今天過得好嗎？", "哇謝謝你！你也喜歡 libie 嗎？她在家睡覺呢。", "你好你好，謝謝關注，見到你很開心！"],
  tuan: ["哈哈謝謝，我們就是普普通通的小日子。", "你好，謝謝支持，libie 在家等我們呢。", "謝謝你喜歡我們的筆記，今天出來逛逛。"],
};
const FAN_SIGNED: Record<Who, string[]> = {
  shu: ["好呀，簽好了，要天天開心哦！", "簽好啦，謝謝你一直支持我們！", "好，寫好了，記得常來看 libie 哦！"],
  tuan: ["簽好了，謝謝你的支持！", "好，簽在這裡，謝謝你關注我們。", "簽好啦，祝你今天愉快！"],
};
const FAN_PLACES = new Set(["market", "clothing", "jewelry", "babyshop", "park", "beach", "pool", "gym", "estate", "travel", "play"]);

interface FanLines { hello: string; reply: string; sign: string; signed: string; photo: string; bye: string; }

interface FanState {
  world: World;
  char: PersonCharacter;
  mover: Mover;
  notebook: THREE.Group;
  lookAt: THREE.Vector3;
  fanName: string;
  fanPitch: number;
  lastSeed: number;
  clock: number;
  nextFanAt: number;
  phase: "idle" | "approach" | "greet" | "leave";
  t: number;
  area: AreaId;
  target: FanTarget | null;
  spawn: Point;
  heading: number;
  prevArea: Record<Who, AreaId>;
  serial: Record<Who, number>;
  spoken: Set<string>;
  lines: FanLines | null;
}

function buildNotebook(): THREE.Group {
  const notebook = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.035), new THREE.MeshStandardMaterial({ color: "#ff2442", roughness: 0.7 }));
  const page = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.04), new THREE.MeshStandardMaterial({ color: "#fff8ec", roughness: 0.9 }));
  page.position.z = 0.006;
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), new THREE.MeshStandardMaterial({ color: "#2c5f6e", roughness: 0.5 }));
  pen.position.set(0.2, 0, 0.05);
  pen.rotation.z = 0.5;
  notebook.add(cover, page, pen);
  notebook.position.set(0, 0.95, 0.42);
  notebook.rotation.x = -0.5;
  notebook.visible = false;
  return notebook;
}

function findFanRoute(world: World, person: FanTarget): { spawn: Point; path: Point[] } | null {
  const nav = world.area(person.area).nav;
  const [bx1, bz1, bx2, bz2] = world.area(person.area).bounds;
  let beside: Point | null = null;
  for (const r of [0.85, 1.05, 1.3]) {
    for (let k = 0; k < 16 && !beside; k++) {
      const a = (k / 16) * TAU;
      const q: Point = [person.pos.x + Math.sin(a) * r, person.pos.z + Math.cos(a) * r];
      if (q[0] > bx1 + 0.4 && q[0] < bx2 - 0.4 && q[1] > bz1 + 0.4 && q[1] < bz2 - 0.4 && !nav.blocked(q[0], q[1])) beside = q;
    }
    if (beside) break;
  }
  if (!beside) return null;
  for (const r of [5.2, 4.2, 6.2, 3.4]) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      const q: Point = [person.pos.x + Math.sin(a) * r, person.pos.z + Math.cos(a) * r];
      if (q[0] < bx1 + 0.4 || q[0] > bx2 - 0.4 || q[1] < bz1 + 0.4 || q[1] > bz2 - 0.4 || nav.blocked(q[0], q[1])) continue;
      const path = world.route(nav, q, beside);
      if (path && pathLength({ x: q[0], z: q[1] }, path) > 1.6) return { spawn: q, path };
    }
  }
  return null;
}

function finishFan(s: FanState): void {
  if (s.target) s.target.fanFace = null;
  s.phase = "idle";
  s.target = null;
  s.nextFanAt = s.clock + 22 + Math.random() * 30;
  s.char.root.visible = false;
  s.mover.stop();
}

function startFanEncounter(s: FanState, person: FanTarget): boolean {
  const best = findFanRoute(s.world, person);
  if (!best) return false;
  let seed = 1 + Math.floor(Math.random() * 900);
  if (seed === s.lastSeed) seed += 7;
  s.lastSeed = seed;
  const female = Math.random() < 0.55;
  const parent = s.char.root.parent;
  s.char.root.remove(s.notebook);
  s.char.dispose();
  s.char = buildExtra("shopper", { seed, build: female ? "shu" : "tuan" });
  s.char.root.scale.multiplyScalar(0.94 + Math.random() * 0.13);
  s.char.nameTag.visible = false;
  s.char.setExpression("smile");
  s.char.root.add(s.notebook);
  if (parent) parent.add(s.char.root);
  s.fanName = pickLine(`fan-name-${female ? "f" : "m"}`, FAN_NAMES[female ? "shu" : "tuan"]);
  s.fanPitch = female ? 1.3 + Math.random() * 0.25 : 0.78 + Math.random() * 0.14;
  s.area = person.area;
  s.target = person;
  s.spawn = best.spawn;
  s.char.root.position.set(best.spawn[0], s.world.floorY(s.area, best.spawn[0], best.spawn[1]), best.spawn[1]);
  s.char.root.visible = true;
  s.char.setPose("stand", { blend: 0 });
  s.char.snap(best.spawn[0], best.spawn[1], Math.atan2(person.pos.x - best.spawn[0], person.pos.z - best.spawn[1]));
  s.mover.nav = s.world.area(s.area).nav;
  s.mover.start(best.path, 1.45);
  s.heading = s.mover.heading;
  s.char.setAction("wave", { intensity: 1.1 });
  s.phase = "approach";
  s.t = 0;
  return true;
}

function stepFanGreet(s: FanState, target: FanTarget, selfie: boolean): void {
  const pos = s.char.root.position;
  s.heading = selfie ? 0 : Math.atan2(target.pos.x - pos.x, target.pos.z - pos.z);
  s.char.setLookAt(s.lookAt.set(target.pos.x, target.pos.y + 1.2, target.pos.z));
  const name = target.who === "shu" ? "小鼠" : "小團";
  const fill = (line: string) => line.replaceAll("{name}", name).replace("小團（小鼠）", target.who === "shu" ? "小團" : "小鼠");
  s.lines ??= {
    hello: fill(pickLine("fan-hello", FAN_HELLO)),
    reply: pickLine(`fan-reply-${target.who}`, FAN_REPLY[target.who]),
    sign: pickLine("fan-sign", FAN_SIGN),
    signed: pickLine(`fan-signed-${target.who}`, FAN_SIGNED[target.who]),
    photo: pickLine("fan-photo", FAN_PHOTO),
    bye: fill(pickLine("fan-bye", FAN_BYE)),
  };
  const lines = s.lines;
  const sayOnce = (key: string, at: number, speaker: string, line: string, kind: FanTalkDetail["kind"] = "talk") => {
    if (s.t >= at && !s.spoken.has(key)) {
      s.spoken.add(key);
      const isFan = speaker === s.fanName;
      fanSay({ speaker, line, who: target.who, kind, place: s.area, fan: isFan, pitch: isFan ? s.fanPitch : undefined });
    }
  };
  sayOnce("hello", 0.1, s.fanName, lines.hello);
  sayOnce("reply", 2.2, name, lines.reply);
  sayOnce("sign", 4.2, s.fanName, lines.sign, "sign");
  sayOnce("signed", 6.4, name, lines.signed, "sign");
  sayOnce("photo", 8.2, s.fanName, lines.photo, "photo");
  sayOnce("bye", 10.6, s.fanName, lines.bye);
  const action: PersonAction = s.t < 2.2 ? "cheer" : s.t < 4.2 ? "talk" : s.t < 8.2 ? "carry" : s.t < 10.6 ? "callVideo" : "wave";
  if (s.char.action !== action) s.char.setAction(action, { intensity: 1.1 });
  s.notebook.visible = s.t >= 4.2 && s.t < 8.2;
  const theirs: PersonAction = s.t < 2.2 ? "wave" : s.t < 4.2 ? "talk" : s.t < 8.2 ? "press" : s.t < 10.6 ? "callVideo" : "wave";
  if (target.char.action !== theirs) target.char.setAction(theirs, { intensity: 1.05 });
  if (s.t >= 11.8) {
    s.notebook.visible = false;
    const nav = s.world.area(s.area).nav;
    const path = s.world.route(nav, [pos.x, pos.z], s.spawn);
    if (!path) { finishFan(s); return; }
    s.mover.nav = nav;
    s.mover.start(path, 1.45);
    s.char.setAction("wave", { intensity: 1 });
    s.phase = "leave";
    s.t = 0;
  }
}

function stepFanState(s: FanState, dt: number, people: readonly FanTarget[], bodies: readonly Body[]): void {
  s.clock += dt;
  for (const p of people) {
    if (p.area !== s.prevArea[p.who]) {
      s.prevArea[p.who] = p.area;
      if (p.area !== "home" && p.area !== "town") s.serial[p.who]++;
      if (FAN_PLACES.has(p.area)) s.nextFanAt = Math.min(s.nextFanAt, s.clock + 2 + Math.random() * 4);
    }
  }
  if (s.phase === "idle") {
    if (s.clock >= s.nextFanAt) {
      for (const p of people) {
        if (!FAN_PLACES.has(p.area) || !p.arrived || !isInfluencer(p.who)) continue;
        if (startFanEncounter(s, p)) break;
        s.nextFanAt = s.clock + 8;
      }
    }
    if (s.phase === "idle") return;
  }
  const target = s.target;
  if (!target || target.area !== s.area) { finishFan(s); return; }
  s.t += dt;
  const selfie = s.phase === "greet" && s.t >= 8.2 && s.t < 10.6;
  target.fanFace = selfie ? { x: target.pos.x, z: target.pos.z + 6 } : { x: s.char.root.position.x, z: s.char.root.position.z };
  let speed = 0;
  if (s.phase === "approach" || s.phase === "leave") {
    const done = s.mover.step(dt, bodies);
    speed = s.mover.speed;
    s.heading = s.mover.heading;
    s.char.root.position.y = s.world.floorY(s.area, s.char.root.position.x, s.char.root.position.z);
    if (done) {
      if (s.phase === "leave") { finishFan(s); return; }
      s.phase = "greet"; s.t = 0; s.spoken = new Set(); s.lines = null;
      s.char.setAction("cheer", { intensity: 1.1 });
    }
  } else {
    stepFanGreet(s, target, selfie);
  }
  s.char.update(dt, speed, s.heading);
}

export class FanActor {
  private readonly s: FanState;
  constructor(world: World) {
    const char = buildExtra("shopper", { seed: 42 });
    char.root.visible = false;
    char.nameTag.visible = false;
    char.setExpression("smile");
    const notebook = buildNotebook();
    char.root.add(notebook);
    this.s = {
      world, char, mover: new Mover(char.root.position, world.area("home").nav), notebook,
      lookAt: new THREE.Vector3(), fanName: "路人粉絲", fanPitch: 1.25, lastSeed: 42, clock: 0,
      nextFanAt: 0, phase: "idle", t: 0, area: "home", target: null, spawn: [0, 0], heading: 0,
      prevArea: { tuan: "home", shu: "home" }, serial: { tuan: 0, shu: 0 }, spoken: new Set(), lines: null,
    };
  }
  get char(): PersonCharacter { return this.s.char; }
  get pos(): THREE.Vector3 { return this.s.char.root.position; }
  get visible(): boolean { return this.s.phase !== "idle"; }
  update(dt: number, people: readonly FanTarget[], bodies: readonly Body[]): void { stepFanState(this.s, dt, people, bodies); }
  dispose(): void { this.s.char.dispose(); }
}
