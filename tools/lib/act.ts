/* Plays one thing without a page or pictures and writes down, second by second, what each of the two really does.
   node act.mjs <what> [seconds]     what: gym/跑步機 · doing/{"kind":"tv"} · solo/book · activity/balcony · cat/pet · item/bookshelf.use */
import "./dom";
import * as THREE from "three";
import * as A from "@app/actors";
import { PLACE_ICON } from "@app/buttonIcons";
import { buildFurniture } from "@app/furnish";
import { createHomeState } from "@app/homeState";
import { PLACE_ACTS } from "@app/placeActs";
import { getPlace, placeIfBuilt, visitors } from "@app/places";
import { sceneFor, type Situation } from "@app/scenes";
import type { PlaceId, Scene3D, Who } from "@app/sceneTypes";

const [what = "", secondsText] = process.argv.slice(2);
const WHO: Who[] = ["tuan", "shu"];
const DT = 0.05;
// people look about by chance: the same chance every time
let seed = 7;
Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const CALM = {
  activity: "sofa", workday: null, doing: null, solo: {}, catCare: null, walk: {}, hour: 15, beat: 0, tv: false, gaming: false, dish: "tomato-egg",
  fitness: "dumbbell", intensity: 2, kettleOn: false, drink: null, microwaveOn: false, laundry: "idle", sweating: false, soakDone: false,
  cupCount: 5, cupPart: "back", dirtyCount: 3, litterClean: false, fridgeOpen: false, finished: null, jobs: null,
} as unknown as Situation;

const cut = what.indexOf("/");
const [kind, name] = [what.slice(0, cut), what.slice(cut + 1)];
const place = kind in PLACE_ACTS ? (kind as PlaceId) : null;
const faults = new Set<string>();
const notes = new Set<string>();
function sceneOf(): Scene3D {
  if (place) {
    const act = PLACE_ACTS[place].find((a) => a.step === name);
    if (!act) throw new Error(`${place} has no "${name}". It has: ${PLACE_ACTS[place].map((a) => a.step).join(", ")}`);
    if (!PLACE_ICON[act.label]) notes.add(`the button 「${act.label}」 has no picture of its own (a star instead): name it in USED_FOR of buttonIcons.ts`);
    if (act.label.length > 5) notes.add(`the button cuts 「${act.label}」 to 5 characters: shorten it, or add it to SHORT in App.tsx`);
    const one = (who: Who) => ({ spot: `${place}/${name}.${who}` as const, ...act[who], action: act[who].action ?? null });
    return { ...sceneFor(CALM), tuan: one("tuan"), shu: one("shu") };
  }
  if (kind === "doing") return sceneFor({ ...CALM, doing: JSON.parse(name) });
  if (kind === "solo") return sceneFor({ ...CALM, activity: "work", solo: { tuan: name as never } });
  if (kind === "activity") return sceneFor({ ...CALM, activity: name as never });
  if (kind === "cat") return sceneFor({ ...CALM, activity: "work", catCare: name as never });
  if (kind === "item") return sceneFor({ ...CALM, activity: "work", walk: { tuan: `item:${name}` } });
  throw new Error(`"${what}"? Places: ${Object.keys(PLACE_ACTS).join(", ")} (as gym/跑步機). At home: doing/{…}, solo/…, activity/…, cat/…, item/<id>.<spot>`);
}

/* ---- the world, as House3D.tsx puts it together ---- */
const wanted = sceneOf();
const home = buildFurniture();
const world = new A.World(home);
const actors = new A.Actors(home, world, new A.PersonActor("tuan", world), new A.PersonActor("shu", world), new A.CatActor(world));
const state = createHomeState(home);
for (const who of WHO) actors[who].dress("home");
visitors[0] = actors.tuan.pos;
visitors[1] = actors.shu.pos;
new THREE.Group().add(actors.tuan.char.root, actors.shu.char.root, actors.cat.char.root);
const input = {
  scene: null, arrived: {}, visiting: {}, night: false, tvFilm: 0, tvPlaying: false, pcMode: "work", fitness: { tuan: 0, shu: 0 }, drink: null,
  vacuum: null, camera: new THREE.Vector3(0, 6, 8), using: { tuan: null, shu: null },
} as any;
let t = 0;
function step(scene: Scene3D): void {
  t += DT;
  actors.update(DT, state.roundSofaAngle());
  for (const who of WHO) {
    input.arrived[who] = actors[who].arrived;
    input.visiting[who] = actors[who].visiting;
    input.using[who] = actors[who].using ?? null;
  }
  input.arrived.cat = actors.cat.arrived;
  input.scene = scene;
  state.update(DT, t, input);
  for (const id of new Set(WHO.map((who) => actors[who].area as string))) if (id !== "home" && id !== "town") placeIfBuilt(id as PlaceId)?.update(DT, t, false);
}
const built = place && getPlace(place);
if (built) {
  for (let i = 0; i < 400 && !built.prepare(); i++);
  built.group.updateMatrixWorld(true);
}
/** Points are told in the place's own axes, as in placeActs.ts. */
const [ox, oz] = built ? [built.group.position.x, built.group.position.z] : [0, 0];
// they start at the entrance of the place, or busy with something else at home
const start: Scene3D = place && name !== "entry"
  ? { ...wanted, tuan: { spot: `${place}/entry.tuan`, action: null }, shu: { spot: `${place}/entry.shu`, action: null } }
  : sceneFor({ ...CALM, activity: kind === "activity" && name === "work" ? "sofa" : "work" });
actors.setScene(start);
actors.snapAll(0);
for (let i = 0; i < 20; i++) step(start);
actors.setScene(wanted);
if (place && name === "entry") actors.snapAll(0);

/* ---- what to look at ---- */
const bone = (who: Who, n: string) => actors[who].char.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
/** From the nearer hand to the point the act is meant for; -1 = the act has no point. */
function gap(who: Who): number {
  const at = (actors[who] as unknown as { opts: { at?: THREE.Vector3 | null } }).opts.at;
  if (!at || !actors[who].char.action) return -1;
  actors[who].char.root.updateMatrixWorld(true);
  return Math.min(...["fing1L", "fing1R", "fing2L", "fing2R"].map((n) => bone(who, n).distanceTo(at)));
}
/** Acts that touch their point, and how near is near enough (m). For the others the point is only where they look. */
const NEAR: Record<string, number> = {
  press: 0.18, openDoor: 0.18, pushDoor: 0.18, slideDoor: 0.18, openWindow: 0.18, pickUp: 0.18, putDown: 0.18, wipe: 0.18, chop: 0.18, washVeg: 0.18, dishes: 0.18,
  washHands: 0.18, type: 0.18, serve: 0.18, loadLaundry: 0.18, hangLaundry: 0.18, checkTemp: 0.18, stethoscope: 0.2, bandage: 0.2, takePulse: 0.2, tuckIn: 0.25,
  petCat: 0.18, brushCat: 0.2, stir: 0.35, scoopLitter: 0.35, feedCat: 0.35, waterPlant: 0.5,
};
const COMPANY = new Set(["talk", "wave", "cheer", "hug", "holdHands", "highFive", "giveCup"]);
interface Line { sig: string; from: number; to: number; text: string; near: number; at: string }
const log: Record<Who, Line[]> = { tuan: [], shu: [] };
const arrived: Record<Who, number> = { tuan: -1, shu: -1 };
const over: Record<Who, number> = { tuan: -1, shu: -1 };
const last = { tuan: actors.tuan.pos.clone(), shu: actors.shu.pos.clone() };
const area = { tuan: actors.tuan.area as string, shu: actors.shu.area as string };
const ends = built as unknown as { done?(who: Who): boolean } | null;
const limit = Number(secondsText) || (place ? 200 : 60); // outside until both are over
let s = 0;
for (; s < limit + 60; s += DT) {
  step(wanted);
  for (const who of WHO) {
    const p = actors[who], q = p.char;
    const deed = built?.doing(who) ?? null;
    const done = ends?.done?.(who) ?? false;
    const moved = Math.hypot(p.pos.x - last[who].x, p.pos.z - last[who].z);
    if (moved > 0.3 && p.area === area[who] && s > 0.2) faults.add(`${who} jumps ${moved.toFixed(1)} at ${s.toFixed(1)} s (${p.at?.key})`);
    last[who].copy(p.pos);
    area[who] = p.area;
    if (arrived[who] < 0 && (p.arrived || p.visiting || deed)) arrived[who] = s;
    if (done && over[who] < 0) over[who] = s;
    if (over[who] >= 0 && !done && place) faults.add(`${who} starts again at ${s.toFixed(0)} s although it was over`);
    const carry = p.using?.carry;
    const what_ = done ? "over" : deed ? deed.id || "(deed without id)" : p.phase;
    const sig = `${what_}|${q.pose}|${q.action}|${carry}`;
    const list = log[who];
    let line = list[list.length - 1];
    if (!line || line.sig !== sig) {
      line = { sig, from: s, to: s, near: Infinity, at: "", text: `${what_.padEnd(12)} ${q.pose.padEnd(7)} ${(q.action ?? "-").padEnd(12)}${carry ? `holds ${carry}` : ""}` };
      list.push(line);
    }
    line.to = s;
    line.at = `${(p.pos.x - ox).toFixed(2)},${(p.pos.z - oz).toFixed(2)}`;
    if (Math.round(s / DT) % 4 === 0) {
      const d = gap(who);
      if (d >= 0) line.near = Math.min(line.near, d);
      const mate = actors[who === "tuan" ? "shu" : "tuan"];
      if (q.action && COMPANY.has(q.action) && p.area !== mate.area) faults.add(`${who}: ${q.action} at ${s.toFixed(0)} s, but the other one is not there`);
      if (p.phase === "there" && !p.seated && q.pose === "stand" && mate.phase === "there" && !mate.seated && p.area === mate.area && Math.hypot(p.pos.x - mate.pos.x, p.pos.z - mate.pos.z) < 0.36) faults.add("they stand inside each other");
    }
  }
  const ready = Math.max(arrived.tuan, arrived.shu);
  if (arrived.tuan >= 0 && arrived.shu >= 0 && s > ready + limit) break;
  if (over.tuan >= 0 && over.shu >= 0 && s > Math.max(over.tuan, over.shu) + 10) break;
}

/* ---- the report ---- */
for (const who of WHO) {
  console.log(`\n${who === "tuan" ? "小團 tuan" : "小鼠 shu"}  ${wanted.walk?.[who] ?? wanted[who].spot}   ${arrived[who] < 0 ? "NEVER GOT THERE" : `there after ${arrived[who].toFixed(1)} s`}${over[who] >= 0 ? `, over after ${over[who].toFixed(1)} s` : ""}`);
  console.log("   from     to  doing        pose    action       floor point      hand to its point");
  for (const l of log[who]) {
    if (l.to - l.from < 0.12) continue;
    const act = l.sig.split("|")[2]!;
    const reach = l.near < Infinity ? `${(l.near * 100).toFixed(0)} cm${l.near > (NEAR[act] ?? Infinity) && l.to - l.from > 1 ? "  <- does not reach" : ""}` : "";
    if (reach.includes("<-")) faults.add(`${who}: ${act} at ${l.from.toFixed(0)} s, the hand stays ${(l.near * 100).toFixed(0)} cm away from its point`);
    console.log(`  ${l.from.toFixed(1).padStart(5)}  ${l.to.toFixed(1).padStart(5)}  ${l.text.padEnd(33)} ${l.at.padEnd(15)}  ${reach}`);
  }
  if (place && !secondsText && arrived[who] >= 0 && over[who] < 0) faults.add(`${who} never ends: every act is done once (once.ts)`);
  if (arrived[who] < 0 && !(kind === "item" && who === "shu")) faults.add(`${who} never got to ${wanted[who].spot}`);
  const p = actors[who];
  if (p.phase === "there" && !p.seated && p.char.pose === "stand" && p.pos.y < 0.05 && !p.at?.spot.y && world.area(p.area).nav.blocked(p.pos.x, p.pos.z, 0.05)) faults.add(`${who} stands in a piece of furniture at ${p.pos.x.toFixed(2)}, ${p.pos.z.toFixed(2)}`);
}
console.log("");
for (const n of notes) console.log(`note: ${n}`);
for (const f of faults) console.log(`FAULT: ${f}`);
if (!faults.size) console.log("no faults seen (positions and hands only: look at it once with `look`)");
process.exit(faults.size ? 1 : 0);
