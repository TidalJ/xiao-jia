/* 小團's IT company, laid out: pantry 茶水間 at the back left, open desks in front, glass 會議室 at the back right, entrance towards +Z. */
import * as THREE from "three";
import { SIZE, type Anchor, type ColorName, type Piece } from "./lod";
import { buildBins } from "./bins";
import { buildOfficeChair } from "./chair";
import { buildCoffeeMachine } from "./coffee";
import { buildCounter, COUNTER_SLOTS } from "./counter";
import { buildCompanySign, buildDoorMat, buildPendantLamp, buildRug, buildRulesBoard, buildWallClock } from "./decor";
import { buildDesk, buildTuanDesk, updateCodeScreens } from "./desk";
import { buildOfficeFridge } from "./fridge";
import { fuse, painter } from "./fuse";
import { buildKettle } from "./kettle";
import { buildCafeChair, buildLunchTable } from "./lunch";
import { buildMeetingChair, buildMeetingTable } from "./meeting";
import { buildMicrowave } from "./microwave";
import { buildFicus, buildMonstera, buildPlanterDivider, buildSnakePlant } from "./plants";
import { buildEntrance, buildMeetingDoor, buildShell, buildWindow, D, ENTRY, ROOM, W, X0, X1, Z0, Z1 } from "./shell";
import { buildSink } from "./sink";
import { buildSnackCabinet } from "./snacks";
import type { ColleagueLook } from "./colleagues";
import { buildTeaBox } from "./tea";
import { setBatch } from "./util";
import { registerChair } from "../../chairs";
import { buildWaterDispenser } from "./water";
import { buildProjectorScreen, buildWhiteboard, presenterSpotAt } from "./whiteboard";

/** What the lead needs to place a figure. `does` is a PersonAction of parts/characters ("type", "drink", "eat", "talk"), "listen" (looks at the presenter) or "wait" (for the microwave, phone in hand). */
export interface OfficePerson { kind: string; at: Anchor; does: string; /** shirt and hair of the old game, see buildColleague in colleagues.ts */ look: ColleagueLook; /** speech bubble text of the old game */ says?: string }
/** Same fields as the game's `nightRef.interactives` entries. */
export interface OfficeInteractive { label: string; piece: Piece; targets: THREE.Object3D[]; apply: (k: number, t: number) => void; toast: (on: boolean) => string; spot: Anchor }
export interface OfficePlace {
  group: THREE.Group; size: [number, number]; obstacles: [number, number, number, number][]; spots: Record<string, Anchor>; people: OfficePerson[];
  interactives: OfficeInteractive[]; update: (t: number, night: boolean) => void; /** result of the walking check: spots that can't be reached (must be empty) */ check: { unreachable: string[]; overlaps: string[] };
}

/** Toasts of the old game, word for word. */
const TOAST: Record<string, [on: string, off: string]> = {
  "公司零食櫃": ["零食櫃打開：薯片餅乾堅果飲料，下午茶隨便拿", "零食櫃關好，別被老闆發現"],
  "茶水間咖啡機": ["咖啡機磨豆萃取中，濃縮咖啡流進杯子", "咖啡好了，加奶加糖自己來"],
  "茶水間燒水壺": ["燒水壺開始燒水，紅燈亮了咕嘟咕嘟", "燒水壺關了"],
  "茶包盒": ["挑一包茶：紅茶綠茶烏龍菊花，茶包在杯裡上下泡", "茶泡好了，慢慢喝"],
  "茶水間水槽": ["水龍頭開了，沖沖杯子洗洗手", "水關好了，杯子放瀝水架"],
  "茶水間微波爐": ["微波爐熱便當中，燈亮了轉盤轉起來", "叮！便當熱好了，小心燙"],
  "公司冰箱": ["冰箱打開：飲料便當牛奶優格，寫了名字的別亂拿", "冰箱關好了，省電"],
  "飲水機": ["飲水機出水，咕嚕咕嚕冒泡泡，紅色是熱水小心燙", "水接好了，多喝水"],
  "午休餐桌": ["午休餐桌：同事一起吃便當，聊聊週末去哪玩", "午休餐桌：同事一起吃便當，聊聊週末去哪玩"],
  "會議室開會": ["會議室開會：白板投影，匯報進度", "會議室開會：白板投影，匯報進度"],
  "小團工位": ["小團工位：coding 中，螢幕代碼滾動", "小團工位：coding 中，螢幕代碼滾動"],
  "回收桶": ["回收桶：瓶子紙張分好類再丟", "蓋子關好了"],
};

/** An anchor of a piece in the space of the place. */
function world(p: THREE.Object3D, a: Anchor, floorY = 0): Anchor {
  p.updateMatrixWorld(true);
  const at = new THREE.Vector3(...a.at).applyMatrix4(p.matrixWorld), ap = new THREE.Vector3(a.approach[0], 0, a.approach[1]).applyMatrix4(p.matrixWorld);
  const r = (v: number) => Math.round(v * 1000) / 1000; let f = a.facing + p.rotation.y; f = Math.atan2(Math.sin(f), Math.cos(f)); if (f < -Math.PI + 1e-6) f = Math.PI;
  return { ...a, at: [r(at.x), r(a.pose === "stand" ? floorY : at.y), r(at.z)], facing: f, approach: [r(ap.x), r(ap.z)] };
}

/** Invisible box to tap on, a little larger than small pieces so that a finger finds them. */
function hitBox(p: Piece): THREE.Mesh {
  const b = new THREE.Box3(), inv = new THREE.Matrix4().copy(p.matrixWorld).invert(), q = new THREE.Box3(), i = p.userData.piece; p.updateMatrixWorld(true); inv.copy(p.matrixWorld).invert();
  p.traverseVisible((o) => { if (o instanceof THREE.Mesh) { o.geometry.computeBoundingBox(); b.union(q.copy(o.geometry.boundingBox!).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); } });
  const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); if (i.mount === "surface") { s.x = Math.max(s.x, 0.5); s.y = Math.max(s.y, 0.42) + 0.05; s.z = Math.max(s.z, 0.5); c.y = Math.max(c.y, s.y / 2); }
  const m = new THREE.Mesh(new THREE.BoxGeometry(s.x + 0.04, s.y + 0.04, s.z + 0.04), HIT); m.position.copy(c); m.name = `hit-${i.label ?? p.name}`; m.userData.isHitBox = true; m.userData.label = i.label; p.add(m); return m;
}
/** Soft round glows lying flat, as one mesh: bright in the middle, nothing at the rim. */
function pools(parent: THREE.Object3D, list: [x: number, y: number, z: number, r: number, depth?: number][]): THREE.Mesh {
  const N = 30, R = [0, 0.2, 0.4, 0.6, 0.8, 1], pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const [x, y, z, r, d = r] of list) for (let j = 0; j < R.length; j++) for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, o = pos.length / 3, e = j * N + i, b = o - e; pos.push(x + Math.sin(a) * R[j]! * r, y, z + Math.cos(a) * R[j]! * d); nor.push(0, 1, 0); col.push(1, 1, 1, (1 - R[j]! ** 2) ** 2);
    if (j < R.length - 1) { const f = b + j * N + ((i + 1) % N); idx.push(o, o + N, f + N); if (j) idx.push(o, f + N, f); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, GLOW); m.renderOrder = 3; m.visible = false; m.name = "mv-pool"; parent.add(m); return m;
}
const GLOW = new THREE.MeshBasicMaterial({ color: "#ffb765", vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }); GLOW.name = "glow-pool";
const HIT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false, visible: false }); HIT.name = "hit"; // a ray still finds it, but it costs no draw

/** Still things are joined per part of the floor: what is out of the picture there costs nothing. */
const zone = (p: THREE.Object3D) => (p.name === "office-shell" ? "room" : p.position.x > ROOM.x0 && p.position.z < ROOM.z1 ? "meeting" : p.position.z < 0.2 ? "pantry" : "desks");
/** Undersides on the floor and on the worktop, backs at the back wall. */
const hidden = (_x: number, y: number, z: number, _nx: number, ny: number, nz: number, cast: boolean) => (ny < -0.3 && y < 0.03) || (ny < -0.97 && (Math.abs(y - SIZE.counterH) < 0.006 || (!cast && y < 1.2))) || (nz < -0.3 && z < Z0 + 0.06);

/** The whole place at once. */
export function buildPlace(): OfficePlace { const s = steps(); for (;;) { const r = s.next(); if (r.done) return r.value; } }
/** The same in short steps, so that the picture keeps moving meanwhile: call next() once a frame until `done`; it yields how much is ready (0..1) and returns the place. */
export function* steps(): Generator<number, OfficePlace> {
  const work = build(); for (let i = 1; ; i++) { setBatch(true); let r: IteratorResult<number, OfficePlace>; try { r = work.next(); } finally { setBatch(false); } if (r.done) return r.value; yield Math.min(0.99, i / STEPS); }
}
const STEPS = 57;
function* build(): Generator<number, OfficePlace> {
  const group = new THREE.Group(); group.name = "office";
  const obstacles: [number, number, number, number][] = [], names: string[] = [], spots: Record<string, Anchor> = {}, people: OfficePerson[] = [], interactives: OfficeInteractive[] = [];
  const still = new THREE.Group(); still.name = "office-still"; group.add(still);
  type Tick = (t: number, night: number) => void; const ticks: Tick[] = [];
  const block = (n: string, x: number, z: number, w: number, d: number) => { obstacles.push([x, z, w, d]); names.push(n); };
  /** Put a piece down. Footprint goes to the obstacles, a label makes it interactive. */
  const add = <P extends Piece>(p: P, x: number, z: number, ry = 0, y = 0, o: { spot?: string; solid?: boolean } = {}): P => {
    p.position.set(x, y, z); p.rotation.y = ry; group.add(p); p.userData.animate?.(0, 0); const i = p.userData.piece, turned = Math.abs(Math.sin(ry)) > 0.7;
    if (i.footprint[0] > 0 && y === 0 && o.solid !== false) block(p.name, x, z, i.footprint[turned ? 1 : 0], i.footprint[turned ? 0 : 1]);
    if (i.label && TOAST[i.label]) { const a = i.anchors.find((q) => q.name === (o.spot ?? "use")) ?? i.anchors[0]!, s = world(p, a); spots[i.label] = s;
      const [on, off] = TOAST[i.label]!; interactives.push({ label: i.label, piece: p, targets: [hitBox(p)], apply: (k, t) => p.userData.animate?.(k, t), toast: (v) => (v ? on : i.label === "茶水間燒水壺" && p.userData.state === "boiled" ? "倒熱水泡茶啦" : off), spot: s }); }
    return p;
  };

  group.add(buildShell()); yield 0;
  // walls as obstacles
  const T = 0.16; block("wall-back", 0, Z0 - T / 2, W + 2 * T, T); block("wall-left", X0 - T / 2, 0, T, D); block("wall-right", X1 + T / 2, 0, T, D);
  const e0 = ENTRY.x - ENTRY.w / 2, e1 = ENTRY.x + ENTRY.w / 2; block("wall-front-l", (X0 + e0) / 2 - 0.05, Z1 + T / 2, e0 - X0, T); block("wall-front-r", (e1 + X1) / 2 + 0.05, Z1 + T / 2, X1 - e1, T);
  const d0 = ROOM.doorZ - ROOM.doorW / 2, d1 = ROOM.doorZ + ROOM.doorW / 2;
  block("glass-front", (ROOM.x0 + ROOM.x1) / 2, ROOM.z1, ROOM.x1 - ROOM.x0, 0.09); block("glass-side", ROOM.x0, (ROOM.z0 + d0) / 2, 0.12, d0 - ROOM.z0 + 0.06); block("glass-side2", ROOM.x0, (d1 + ROOM.z1) / 2, 0.12, ROOM.z1 - d1 + 0.06);

  /* ---- entrance ---- */
  const door = add(buildEntrance(), ENTRY.x, Z1 + T / 2); interactives.push({ label: "公司大門", piece: door, targets: [hitBox(door)], apply: (k, t) => door.userData.animate!(k, t), toast: (v) => (v ? "公司大門開了" : "公司大門關好了"), spot: world(door, door.userData.piece.anchors[1]!) });
  yield 0; spots["入口"] = { ...world(door, door.userData.piece.anchors[1]!), name: "入口" };
  const sign = buildCompanySign(); add(sign, ENTRY.x, Z1 + T / 2 + 0.13, 0, 2.05 - 1.6 + 0.02); sign.position.y = 0.72; yield 0;
  add(buildDoorMat(), ENTRY.x, Z1 - 0.62);

  yield 0;
  /* ---- pantry 茶水間 along the back wall ---- */
  const cx = -3.62, cz = Z0 + 0.36, cy = SIZE.counterH;
  add(buildSnackCabinet(), -8.0, Z0 + 0.28); yield 0; add(buildOfficeFridge(), -6.73, Z0 + 0.4); yield 0;
  const counter = add(buildCounter(), cx, cz); ticks.push((t, n) => counter.userData.animate?.(n, t)); yield 0;
  add(buildCoffeeMachine(), cx + COUNTER_SLOTS.coffee, cz + 0.02, 0, cy); yield 0; add(buildKettle(), cx + COUNTER_SLOTS.kettle, cz, 0, cy); add(buildTeaBox(), cx + COUNTER_SLOTS.tea, cz + 0.02, 0, cy); yield 0;
  add(buildSink(), cx + COUNTER_SLOTS.sink, cz, 0, cy); add(buildMicrowave(), cx + COUNTER_SLOTS.microwave, cz + 0.02, 0, cy); yield 0;
  add(buildWaterDispenser(), -0.74, Z0 + 0.27); add(buildBins(), 0.22, Z0 + 0.26); yield 0;
  const board = add(buildRulesBoard(), 0.24, Z0 + 0.004, 0, 0); ticks.push((t) => board.userData.animate?.(0, t)); yield 0;
  const clock = add(buildWallClock(), -0.74, Z0 + 0.004, 0, 0.17); ticks.push((t) => clock.userData.animate?.(0, t));
  const win = add(buildWindow(1.4), 1.74, Z0 + 0.004); ticks.push((t, n) => win.userData.animate?.(n, t)); yield 0;
  add(buildFicus(), X1 - 0.5, Z1 - 0.55);

  const lx = -4.3, lz = -2.35; add(buildRug(3.7, 2.9, "butter"), lx, lz);
  const table = add(buildLunchTable(), lx, lz, 0, 0, { spot: "seat-front-right" }), ta = table.userData.piece.anchors;
  ticks.push((t) => table.userData.animate?.(0.65, t)); yield 0;
  const cafe: ColorName[] = ["sage", "butter", "butter", "sage"];
  ta.forEach((a, i) => { const s = world(table, a), c = buildCafeChair(cafe[i]!), f = s.facing; add(c, s.at[0] - Math.sin(f) * 0.02, s.at[2] - Math.cos(f) * 0.02, f); });
  spots["午休餐桌·旁邊"] = world(table, ta.find((a) => a.name === "seat-front-left")!);
  const lamp = add(buildPendantLamp("pine"), lx, lz, 0, 0.12); ticks.push((t, n) => lamp.userData.animate?.(n, t)); yield 0;

  /* low green divider between pantry and desks, with wide gaps */
  for (const x of [-7.3, -1.3]) { add(buildPlanterDivider(2.4), x, -0.1); yield 0; }

  /* ---- open-plan desks ---- */
  const pod = function* (x: number, z: number, v: 0 | 1 | 2 | 3, back: boolean, seat: ColorName, p: Omit<OfficePerson, "at" | "kind" | "does">): Generator<number, void> {
    const d = add(buildDesk(v, true), x, z, back ? Math.PI : 0); yield 0; const a = world(d, d.userData.piece.anchors[0]!), f = a.facing;
    add(buildOfficeChair(seat), a.at[0] - Math.sin(f) * 0.03, a.at[2] - Math.cos(f) * 0.03, f); ticks.push((t) => d.userData.animate?.(1, t));
    people.push({ kind: "colleague", at: a, does: "type", ...p }); yield 0;
  };
  const ox = -4.7, oz = 3.05;
  add(buildRug(4.6, 4.3, "denim"), ox, oz);
  yield* pod(ox - 0.77, oz + 0.37, 0, false, "sage", { look: { build: "tuan", shirt: "denim", hair: "#3a2a1e", glasses: "charcoal" } }); yield* pod(ox + 0.77, oz + 0.37, 1, false, "apricot", { look: { build: "shu", shirt: "sage", hair: "#6b4a2a", pants: "denim", skin: "#f1c49c" } });
  yield* pod(ox - 0.77, oz - 0.37, 2, true, "apricot", { look: { build: "shu", shirt: "rose", hair: "#2a2a22", pants: "charcoal" } }); yield* pod(ox + 0.77, oz - 0.37, 3, true, "sage", { look: { build: "tuan", shirt: "sky", hair: "#2a211d", pants: "walnut", skin: "#b57d56" } });
  // 小團's own desk
  const tx = 5.4, tz = 2.55; add(buildRug(3.4, 2.9, "sage"), tx, tz + 0.45);
  yield 0; const mine = add(buildTuanDesk(), tx, tz, 0, 0, { spot: "work" }), ma = spots["小團工位"]!; registerChair(add(buildOfficeChair("denim", true), ma.at[0], ma.at[2] + 0.03, Math.PI), [0, 0.03], 0, 0.92); ticks.push((t) => mine.userData.animate?.(1, t)); yield 0;
  const mon = add(buildMonstera(), tx + 1.65, tz - 0.1); ticks.push((t) => mon.userData.animate?.(0, t));
  add(buildSnakePlant(), X0 + 0.42, Z1 - 0.45); yield 0;

  /* ---- meeting room 會議室 ---- */
  const mx = 5.7, mz = -2.95;
  const md = add(buildMeetingDoor(), ROOM.x0, ROOM.doorZ, -Math.PI / 2); interactives.push({ label: "會議室門", piece: md, targets: [hitBox(md)], apply: (k, t) => md.userData.animate!(k, t), toast: (v) => (v ? "會議室門開了" : "會議室門關好了"), spot: world(md, md.userData.piece.anchors[0]!) });
  const meet = add(buildMeetingTable(), mx, mz, 0, 0, { spot: "seat-left-3" }), sa = meet.userData.piece.anchors;
  ticks.push((t) => meet.userData.animate?.(0.75, t)); yield 0;
  for (const a of sa) { const s = world(meet, a), f = s.facing; add(buildMeetingChair("butter"), s.at[0] - Math.sin(f) * 0.02, s.at[2] - Math.cos(f) * 0.02, f); }
  yield 0; const screen = add(buildProjectorScreen(), mx, Z0 + 0.016); ticks.push((t) => screen.userData.animate?.(0.7, t));
  const wb = add(buildWhiteboard(), 7.86, Z0 + 0.016); ticks.push((t) => wb.userData.animate?.(1, t)); yield 0;
  const seat = (n: string) => world(meet, sa.find((a) => a.name === n)!);
  people.push({ kind: "presenter", at: world(screen, presenterSpotAt(-1)), does: "talk", look: { build: "tuan", shirt: "ink", hair: "#2a2a22", suit: true } });
  people.push({ kind: "colleague", at: seat("seat-left-1"), does: "listen", look: { build: "tuan", shirt: "terracotta", hair: "#4a3220", style: "knot" } }, { kind: "colleague", at: seat("seat-left-2"), does: "listen", look: { build: "shu", shirt: "pine", hair: "#2a2a22", glasses: "walnut" } }, { kind: "colleague", at: seat("seat-right-2"), does: "listen", look: { build: "shu", shirt: "rose", hair: "#6b4a2a" } });
  add(buildFicus(), X1 - 0.5, ROOM.z1 - 0.55);

  /* ---- colleagues in the pantry ---- */
  const free = (name: string, x: number, z: number, facing: number): Anchor => ({ name, at: [x, 0, z], facing, pose: "stand", approach: [x, z] });
  people.push({ kind: "colleague", at: free("coffee-break", -6.3, -3.85, 1.1), does: "drink", look: { build: "tuan", shirt: "butter", hair: "#2a2a22", pants: "denim" } });
  people.push({ kind: "colleague", at: free("waiting-for-microwave", -1.15, -4.2, 2.75), does: "wait", look: { build: "tuan", shirt: "apricot", hair: "#231d1b", pants: "charcoal", glasses: "charcoal", skin: "#8f5f43" } });
  people.push({ kind: "colleague", at: world(table, ta[0]!), does: "eat", look: { build: "shu", shirt: "rose", hair: "#6b4a2a" }, says: "今天便當好香！" });
  people.push({ kind: "colleague", at: world(table, ta[1]!), does: "eat", look: { build: "tuan", shirt: "sage", hair: "#2a2a22", pants: "denim" }, says: "下午茶我請咖啡" });
  // the fourth of the desks looks after the plant next to 小團's desk: somebody to ask across the screens
  people[3]!.at = free("by-the-monstera", 6.6, 1.72, 0.55); people[3]!.does = "water";
  for (const p of people) if (p.at.pose === "stand") block(`person ${p.at.name}`, p.at.at[0], p.at.at[2], 0.36, 0.36);

  /* warm pools of light at night: soft discs, no light sources */
  const glow = pools(group, [[lx, 0.03, lz, 2.1], [lx, 0.665, lz, 0.95], [tx + 0.35, 0.03, tz + 0.5, 2.2], [ox, 0.03, oz, 2.9], [mx, 0.03, mz, 2.9], [cx + 0.9, 0.03, cz + 1.0, 2.0], [cx + 0.95, 0.787, cz + 0.02, 1.9, 0.32], [tx, 0.647, tz, 0.92, 0.38], [ENTRY.x, 0.03, Z1 - 0.9, 1.5]]);
  ticks.push((_t, n) => { glow.visible = n > 0; });

  yield 0;
  const paint = painter(); yield* fuse(group, still, paint, { rigid: (n) => /chair|ficus|planter|snake/.test(n), zone, hidden });
  const update = (t: number, night: boolean) => { updateCodeScreens(t); for (const f of ticks) f(t, night ? 1 : 0); paint.sync(); };
  update(0, false); let checked: OfficePlace["check"] | undefined;
  return { group, size: [W, D], obstacles, spots, people, interactives, update, get check() { return (checked ??= check(obstacles, names, spots)); } };
}

/** Walk the floor on a 0.05 grid with a body radius of 0.24 from the entrance and report what can't be reached, and furniture that overlaps. */
export function check(obs: [number, number, number, number][], names: string[], spots: Record<string, Anchor>, r = SIZE.bodyR) {
  const s = 0.05, nx = Math.round(W / s), nz = Math.round((D + 1) / s), hit = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
  const cell = (x: number, z: number) => { const i = Math.round((x - X0) / s), j = Math.round((z - Z0) / s); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = X0 + i * s, z = Z0 + j * s; for (const [ox, oz, w, d] of obs) { const dx = Math.max(0, Math.abs(x - ox) - w / 2), dz = Math.max(0, Math.abs(z - oz) - d / 2); if (dx * dx + dz * dz < r * r - 1e-6) { hit[j * nx + i] = 1; break; } } }
  const start = cell(ENTRY.x, Z1 + 0.4), q = [start]; seen[start] = 1; while (q.length) { const c = q.pop()!, i = c % nx, j = (c - i) / nx; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const x = i + a, y = j + b, n = y * nx + x; if (x >= 0 && y >= 0 && x < nx && y < nz && !hit[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
  const unreachable = Object.entries(spots).filter(([, a]) => { const c = cell(a.approach[0], a.approach[1]); if (c < 0 || !seen[c]) return true; if (a.pose === "stand") { const e = cell(a.at[0], a.at[2]); return e < 0 || !seen[e]; } return false; }).map(([n]) => n);
  const overlaps: string[] = [], tucked = /chair/;
  for (let a = 0; a < obs.length; a++) for (let b = a + 1; b < obs.length; b++) { if (tucked.test(names[a]!) !== tucked.test(names[b]!)) continue; const A = obs[a]!, B = obs[b]!, e = 0.015; if (names[a]!.startsWith("wall") && names[b]!.startsWith("wall")) continue; if (Math.abs(A[0] - B[0]) < (A[2] + B[2]) / 2 - e && Math.abs(A[1] - B[1]) < (A[3] + B[3]) / 2 - e) overlaps.push(`${names[a]} x ${names[b]}`); }
  return { unreachable, overlaps };
}
