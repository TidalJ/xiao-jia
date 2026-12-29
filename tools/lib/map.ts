/* Prints the floor of a place, or of a room at home, as text: what is solid, where the named spots are, what is free.
   node map.mjs <place | room of plan.ts> */
import "./dom";
import { buildFurniture } from "@app/furnish";
import { NavGrid } from "@app/nav";
import { PLACE_ACTS } from "@app/placeActs";
import { getPlace } from "@app/places";
import { HOME, HOME_ROOMS, roomAt, wallRects, type Rect } from "@app/plan";
import type { PlaceId, WorldSpot } from "@app/sceneTypes";

const [id = ""] = process.argv.slice(2);
const room = HOME_ROOMS.find((r) => r.id === id);
if (!room && !(id in PLACE_ACTS)) {
  console.log(`"${id}"? Places: ${Object.keys(PLACE_ACTS).join(", ")}. Rooms: ${HOME_ROOMS.map((r) => r.id).join(", ")}`);
  process.exit(1);
}
let bounds: Rect, nav: NavGrid, ox = 0, oz = 0;
let spots: [string, WorldSpot][];
const things: [string, number, number][] = [];
if (room) {
  const home = buildFurniture();
  bounds = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...room.rects.map((r) => r[k]!))) as unknown as Rect;
  nav = new NavGrid([HOME.x1, HOME.z1, HOME.x2, HOME.z2], [...home.obstacles, ...wallRects()]);
  spots = Object.entries(home.spots).filter(([, s]) => roomAt(s.x, s.z) === id);
  for (const it of Object.values(home.items)) if (it.room === id && it.solid.length) things.push([`${it.id}${it.label ? `（${it.label}）` : ""}`, it.x, it.z]);
} else {
  const p = getPlace(id as PlaceId);
  bounds = p.bounds;
  nav = new NavGrid(p.bounds, p.obstacles);
  [ox, oz] = [p.group.position.x, p.group.position.z];
  spots = Object.entries(p.spots);
  for (const t of p.taps) if (!t.label.startsWith("npc:")) things.push([`${t.label}${t.step ? ` -> ${t.step}` : ""}`, (t.box.min.x + t.box.max.x) / 2, (t.box.min.z + t.box.max.z) / 2]);
}
const f = (n: number) => n.toFixed(2);
const CELL = 0.5;
const marks = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const at = new Map<string, string>();
const x0 = Math.ceil((bounds[0] - ox) / CELL) * CELL, z0 = Math.ceil((bounds[1] - oz) / CELL) * CELL;
const cell = (x: number, z: number) => `${Math.round((x - ox - x0) / CELL)},${Math.round((z - oz - z0) / CELL)}`;
// two people at one step share a letter
const names = [...new Set(spots.map(([k]) => k.replace(/\.(tuan|shu)$/, "")))];
for (const [k, s] of spots) {
  const m = marks[names.indexOf(k.replace(/\.(tuan|shu)$/, ""))] ?? "*";
  if (!at.has(cell(s.x, s.z))) at.set(cell(s.x, s.z), m);
}
console.log(`${id}: numbers in ${room ? "world units" : "the place's own axes (as in placeActs.ts); world = +" + f(ox) + ", +" + f(oz)}. x runs right, z down (towards the viewer${room ? "" : " and the entrance"}).`);
console.log(`One sign = ${CELL} x ${CELL}.  # solid, or too tight to stand   . free for a person   letter = a named spot\n`);
const w = Math.floor((bounds[2] - ox - x0) / CELL), d = Math.floor((bounds[3] - oz - z0) / CELL);
let head = "        ";
for (let i = 0; i <= w; i += 4) head += String(+(x0 + i * CELL).toFixed(1)).padEnd(4);
console.log(head);
for (let j = 0; j <= d; j++) {
  let line = "";
  for (let i = 0; i <= w; i++) {
    const x = ox + x0 + i * CELL, z = oz + z0 + j * CELL;
    line += at.get(`${i},${j}`) ?? (room && roomAt(x, z) !== id ? " " : nav.blocked(x, z) ? "#" : ".");
  }
  console.log(`${String(+(z0 + j * CELL).toFixed(1)).padStart(6)}  ${line}`);
}
console.log("\nspots (x, z, facing in radians: 0 looks down the page, PI/2 right, PI up; y = height of the seat)");
names.forEach((n, i) => {
  const who = spots.filter(([k]) => k.replace(/\.(tuan|shu)$/, "") === n);
  console.log(`  ${marks[i] ?? "*"}  ${n.padEnd(room ? 34 : 12)} ${who.map(([k, s]) => `${/\.(tuan|shu)$/.exec(k)?.[1] ?? ""} ${f(s.x - ox)}, ${f(s.z - oz)}, ${f(s.facing)} ${s.pose}${s.y > 0.05 ? ` y=${f(s.y)}` : ""}`.trim()).join("   ")}`);
});
console.log(room ? "\npieces (x, z)" : "\nthings to tap (x, z)");
for (const [n, x, z] of things) console.log(`  ${n}  ${f(x - ox)}, ${f(z - oz)}`);
process.exit(0);
