/* ------------------------------------------------------------------ */
/* Live 3D Yuesao (postpartum nanny) & upstairs rental Tenants        */
/* controllers extracted from actors.ts.                              */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { AreaId } from "../journey";
import { Mover } from "../mover";
import { buildExtra } from "../parts/characters/extras";
import { nameplate } from "../parts/characters/people";
import type { PersonAction, PersonCharacter } from "../parts/characters/types";
import { PLACE_ORIGIN } from "../places";
import type { Point } from "../plan";
import { RENTAL_ROOMS, STAIR, TENANT_SPOTS, tenantById, type RentalState } from "../rental";
import { yuesaoById } from "../yuesao";
import type { World } from "./world";

const YUESAO_TASKS: readonly { at: Point; facing: number; action: PersonAction; secs: number }[] = [
  { at: [0.2, 5.2], facing: 0, action: "stir", secs: 14 },
  { at: [-13.2, -1.6], facing: -Math.PI / 2, action: "holdBaby", secs: 14 },
  { at: [-13.2, -2.7], facing: -Math.PI / 2, action: "press", secs: 10 },
  { at: [1.6, -1.4], facing: Math.PI, action: "serve", secs: 10 },
];

function readYuesaoStore(): { hiredId?: string; interviewId?: string } {
  try { return JSON.parse(localStorage.getItem("home-yuesao") ?? "{}") as { hiredId?: string; interviewId?: string }; }
  catch { return {}; }
}

function attachNameplate(char: PersonCharacter, label: string, build: "tuan" | "shu"): void {
  char.root.remove(char.nameTag);
  char.nameTag = nameplate(label, build);
  char.nameTag.scale.set(0.56, 0.175, 1);
  char.nameTag.visible = true;
  char.root.add(char.nameTag);
}

export class YuesaoController {
  readonly group = new THREE.Group();
  private char: PersonCharacter | null = null;
  private mover: Mover | null = null;
  private id = "";
  private tag = "";
  private checkT = 0;
  private task = 0;
  private taskT = 0;

  constructor(private readonly world: World) {}

  private syncPresence(atHome: boolean, st: { hiredId?: string; interviewId?: string }): void {
    const want = atHome ? (st.interviewId || st.hiredId || "") : "";
    if (want === this.id) return;
    this.id = want;
    if (this.char) { this.group.remove(this.char.root); this.char = null; }
    const cand = yuesaoById(want);
    if (!cand) return;
    this.char = buildExtra("nurse", { seed: cand.seed, build: "shu" });
    this.tag = "";
    this.char.setExpression("smile");
    this.char.root.position.set(0.8, 0, -1.2);
    this.char.root.rotation.y = Math.PI;
    this.group.add(this.char.root);
    this.mover = new Mover(this.char.root.position, this.world.area("home").nav);
    this.task = 0; this.taskT = 0;
  }

  update(dt: number, clock: number, atHome: boolean): void {
    this.checkT -= dt;
    const st = readYuesaoStore();
    if (this.checkT <= 0) { this.checkT = 0.6; this.syncPresence(atHome, st); }
    const char = this.char;
    if (!char || !this.mover) return;
    const cand = yuesaoById(this.id);
    const hired = !st.interviewId && st.hiredId === this.id;
    const label = cand ? (hired ? `月嫂${cand.name}` : `面試·${cand.name}`) : "";
    if (label && label !== this.tag) { this.tag = label; attachNameplate(char, label, "shu"); }
    if (!hired) {
      char.setPose("stand"); char.setAction("talk");
      char.root.rotation.y = Math.PI + Math.sin(clock * 0.6) * 0.15;
      char.update(dt, 0, char.root.rotation.y);
      return;
    }
    const task = YUESAO_TASKS[this.task % YUESAO_TASKS.length]!;
    this.taskT += dt;
    if (!this.mover.moving && Math.hypot(char.root.position.x - task.at[0], char.root.position.z - task.at[1]) > 0.35) {
      const nav = this.world.area("home").nav;
      const from: Point = [char.root.position.x, char.root.position.z];
      this.mover.start(this.world.route(nav, from, nav.nearestOpen(task.at) ?? task.at) ?? [task.at], 1.25);
    }
    if (this.mover.moving) {
      char.setPose("stand"); char.setAction(null);
      this.mover.step(dt, []); char.root.rotation.y = this.mover.heading;
    } else {
      char.setPose("stand"); char.setAction(task.action); char.root.rotation.y = task.facing;
      if (this.taskT > task.secs) { this.task += 1; this.taskT = 0; }
    }
    char.update(dt, this.mover.moving ? this.mover.speed : 0, char.root.rotation.y);
  }
}

interface TenantSlot {
  char: PersonCharacter;
  mover: Mover;
  room: number;
  task: number;
  taskT: number;
  phase: "inside" | "down" | "street" | "up";
  stairT: number;
}

interface TenantsState {
  world: World;
  group: THREE.Group;
  chars: Map<string, TenantSlot>;
  interviewChar: PersonCharacter | null;
  interviewId: string;
  checkT: number;
}

function stepTenantStairs(t: TenantSlot, dt: number, ox: number, oz: number): void {
  t.stairT += dt;
  const down = 3.2, pause = 2.4, up = 3.2;
  const k = t.phase === "down" ? Math.min(1, t.stairT / down)
    : t.phase === "street" ? 1 : 1 - Math.min(1, t.stairT / up);
  const x = STAIR.landing[0] + (STAIR.bottom[0] - STAIR.landing[0]) * k;
  const y = STAIR.groundY * k;
  t.char.root.position.set(ox + x, y, oz + STAIR.landing[1]);
  t.char.root.rotation.y = t.phase === "up" ? -Math.PI / 2 : Math.PI / 2;
  t.char.setPose("stand");
  t.char.setAction(null);
  t.char.update(dt, t.phase === "street" ? 0 : 1.1, t.char.root.rotation.y);
  if (t.phase === "down" && t.stairT >= down) { t.phase = "street"; t.stairT = 0; t.char.setAction("phone"); }
  else if (t.phase === "street" && t.stairT >= pause) { t.phase = "up"; t.stairT = 0; }
  else if (t.phase === "up" && t.stairT >= up) {
    t.phase = "inside"; t.stairT = 0; t.task += 1; t.taskT = 0;
    t.char.root.position.set(ox + TENANT_SPOTS.door.at[0], 0, oz + TENANT_SPOTS.door.at[1]);
  }
}

function syncTenantChars(s: TenantsState, area: AreaId, rental: RentalState | null): void {
  const want = new Map<string, number>();
  if (rental && area === "upstairs") {
    rental.rooms.forEach((r, i) => { if (r.status === "occupied" && r.tenantId) want.set(r.tenantId, i); });
  }
  for (const [id, t] of [...s.chars]) {
    if (!want.has(id)) { s.group.remove(t.char.root); s.chars.delete(id); }
  }
  const [ox, oz] = PLACE_ORIGIN.upstairs;
  for (const [id, room] of want) {
    if (s.chars.has(id)) continue;
    const cand = tenantById(id);
    if (!cand) continue;
    const char = buildExtra("shopper", { seed: cand.seed, build: cand.build });
    char.setExpression("smile");
    attachNameplate(char, `租客·${cand.name}`, cand.build);
    const spot = RENTAL_ROOMS[room]!.spot;
    char.root.position.set(ox + spot[0], 0, oz + spot[1]);
    char.root.rotation.y = RENTAL_ROOMS[room]!.facing;
    s.group.add(char.root);
    s.chars.set(id, {
      char, room, task: room % 3, taskT: 0, phase: "inside", stairT: 0,
      mover: new Mover(char.root.position, s.world.area("upstairs").nav),
    });
  }
  const wantInterview = rental && area === "home" ? rental.interviewId : "";
  if (wantInterview !== s.interviewId) {
    s.interviewId = wantInterview;
    if (s.interviewChar) { s.group.remove(s.interviewChar.root); s.interviewChar = null; }
    const cand = tenantById(wantInterview);
    if (cand) {
      const char = buildExtra("shopper", { seed: cand.seed, build: cand.build });
      char.setExpression("smile");
      attachNameplate(char, `面試·${cand.name}`, cand.build);
      char.root.position.set(2.3, 0, -1.1);
      char.root.rotation.y = Math.PI;
      s.group.add(char.root);
      s.interviewChar = char;
    }
  }
}

function stepTenantSlot(world: World, t: TenantSlot, dt: number, ox: number, oz: number): void {
  if (t.phase !== "inside") { stepTenantStairs(t, dt, ox, oz); return; }
  const room = RENTAL_ROOMS[t.room]!;
  const tasks: { at: Point; facing: number; action: PersonAction; secs: number; stairs?: boolean }[] = [
    { at: [room.spot[0], room.spot[1]], facing: room.facing, action: "read", secs: 16 },
    { at: [TENANT_SPOTS.kitchen.at[0], TENANT_SPOTS.kitchen.at[1]], facing: TENANT_SPOTS.kitchen.facing, action: "stir", secs: 16 },
    { at: [TENANT_SPOTS.living.at[0] + (t.room - 2) * 0.55, TENANT_SPOTS.living.at[1]], facing: TENANT_SPOTS.living.facing, action: "talk", secs: 14 },
    { at: [TENANT_SPOTS.laundry.at[0] + (t.room % 2) * 0.8 - 0.4, TENANT_SPOTS.laundry.at[1]], facing: TENANT_SPOTS.laundry.facing, action: "press", secs: 12 },
    { at: [TENANT_SPOTS.dining.at[0] + (t.room - 2) * 0.4, TENANT_SPOTS.dining.at[1]], facing: TENANT_SPOTS.dining.facing, action: "eat", secs: 14 },
    { at: [TENANT_SPOTS.bath.at[0], TENANT_SPOTS.bath.at[1]], facing: TENANT_SPOTS.bath.facing, action: "washHands", secs: 10 },
    { at: [TENANT_SPOTS.door.at[0], TENANT_SPOTS.door.at[1]], facing: TENANT_SPOTS.door.facing, action: "wave", secs: 4, stairs: true },
  ];
  const task = tasks[t.task % tasks.length]!;
  const char = t.char;
  t.taskT += dt;
  const nav = world.area("upstairs").nav;
  const target: Point = [ox + task.at[0], oz + task.at[1]];
  if (!t.mover.moving && Math.hypot(char.root.position.x - target[0], char.root.position.z - target[1]) > 0.35) {
    const from: Point = [char.root.position.x, char.root.position.z];
    t.mover.start(world.route(nav, from, nav.nearestOpen(target) ?? target) ?? [target], 1.2);
  }
  if (t.mover.moving) {
    char.setPose("stand"); char.setAction(null);
    t.mover.step(dt, []); char.root.rotation.y = t.mover.heading; char.root.position.y = 0;
  } else {
    char.setPose("stand"); char.setAction(task.action); char.root.rotation.y = task.facing;
    if (t.taskT > task.secs) {
      if (task.stairs) { t.phase = "down"; t.stairT = 0; char.root.position.set(ox + STAIR.landing[0], 0, oz + STAIR.landing[1]); }
      else { t.task += 1; t.taskT = 0; }
    }
  }
  char.update(dt, t.mover.moving ? t.mover.speed : 0, char.root.rotation.y);
}

export class TenantsController {
  private readonly s: TenantsState;
  get group(): THREE.Group { return this.s.group; }

  constructor(world: World) {
    this.s = { world, group: new THREE.Group(), chars: new Map(), interviewChar: null, interviewId: "", checkT: 0 };
  }

  update(dt: number, clock: number, area: AreaId): void {
    this.s.checkT -= dt;
    let rental: RentalState | null = null;
    try { rental = JSON.parse(localStorage.getItem("home-rental") ?? "null") as RentalState | null; } catch { rental = null; }
    if (this.s.checkT <= 0) { this.s.checkT = 0.6; syncTenantChars(this.s, area, rental); }
    if (this.s.interviewChar) {
      this.s.interviewChar.setPose("stand");
      this.s.interviewChar.setAction("talk");
      this.s.interviewChar.root.rotation.y = Math.PI + Math.sin(clock * 0.6) * 0.15;
      this.s.interviewChar.update(dt, 0, this.s.interviewChar.root.rotation.y);
    }
    if (area !== "upstairs") return;
    const [ox, oz] = PLACE_ORIGIN.upstairs;
    for (const t of this.s.chars.values()) stepTenantSlot(this.s.world, t, dt, ox, oz);
  }
}
