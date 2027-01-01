/* 二樓出租層 — a whole furnished floor over the home: five bedrooms,
   two bathrooms, a living room, a kitchen and a laundry corner, reached
   only by the outside staircase with its own front door (tenants never
   pass through the owners' home downstairs). The ground-floor facade
   below, the stairs with railings, the landing, mailbox and the 出租
   sign make the independent entrance read at a glance. */
import * as THREE from "three";
import { cyl, put, rbox, sph, torus, type Anchor } from "../shared/kit";
import { bush, ground, lampPost, paint, sign, tree, woodMat } from "../travel/sceneKit";
import { patternTexture, worldUvBox } from "../../surfaces";

const PI = Math.PI;
type Rect = [number, number, number, number];
export interface UpstairsPlace {
  group: THREE.Group; size: [number, number]; obstacles: Rect[];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  /** Dishes and steam on the dining table while eating with a tenant. */
  setMeal(on: boolean): void;
  /** Steam over the cooktop while a tenant is cooking. */
  setCooking(on: boolean): void;
}
const anchor = (name: string, x: number, z: number, facing: number): Anchor =>
  ({ name, at: [x, 0, z], facing, pose: "stand", approach: [x, z] });

const WALL = "#f7efe0";
const WALL_IN = "#f7efe0";
const TRIM = "#b98d5f";
const GLASS = new THREE.MeshStandardMaterial({
  color: "#bfe0ea", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.4,
});
const LAMP = new THREE.MeshStandardMaterial({
  color: "#fff6e0", roughness: 0.5, emissive: new THREE.Color("#ffe9b8"), emissiveIntensity: 0.95,
});
/* Real appliance materials: brushed steel, chrome, black glass, enamel. */
const STEEL = new THREE.MeshStandardMaterial({ color: "#c9ced4", roughness: 0.32, metalness: 0.85 });
const CHROME = new THREE.MeshStandardMaterial({ color: "#e8ecef", roughness: 0.12, metalness: 0.95 });
const BLACK_GLASS = new THREE.MeshStandardMaterial({ color: "#17181c", roughness: 0.16, metalness: 0.35 });
const ENAMEL = new THREE.MeshStandardMaterial({ color: "#f7f8f9", roughness: 0.22, metalness: 0.05 });
const DISPLAY = new THREE.MeshStandardMaterial({
  color: "#0e2a33", roughness: 0.3, emissive: new THREE.Color("#37c8d9"), emissiveIntensity: 0.85,
});
const RUBBER = new THREE.MeshStandardMaterial({ color: "#3c4046", roughness: 0.92 });

/** In short steps, so that the picture goes on meanwhile. */
export function* buildUpstairs(): Generator<void, UpstairsPlace> {
  const g = new THREE.Group(); g.name = "upstairs";
  const obstacles: Rect[] = [];
  const solid = (x: number, z: number, w: number, d: number) => { obstacles.push([x, z, w, d]); };
  const wall = (x: number, z: number, w: number, d: number, h = 1.12, color = WALL_IN) => {
    put(g, rbox(w, h, d, 0.02), paint(color, 0.9), { at: [x, h / 2, z] });
    // sage wainscot with an oak chair rail, like the home downstairs
    const wh = Math.min(0.62, h * 0.55);
    put(g, rbox(w === 0.16 ? 0.2 : w, wh, d === 0.16 ? 0.2 : d, 0.015), paint("#cdd8c2", 0.92), { at: [x, wh / 2, z], shadow: false });
    put(g, rbox(w === 0.16 ? 0.26 : w, 0.05, d === 0.16 ? 0.26 : d, 0.015), woodMat("#c9a06a"), { at: [x, wh + 0.025, z], shadow: false });
    put(g, rbox(w === 0.16 ? 0.24 : w, 0.07, d === 0.16 ? 0.24 : d, 0.02), woodMat(TRIM), { at: [x, h + 0.035, z] });
    solid(x, z, Math.max(w, 0.3), Math.max(d, 0.3));
  };
  yield;
  /* wall run along x at z, with door gaps at the given centres */
  const wallX = (x1: number, x2: number, z: number, doors: number[], h = 1.12) => {
    let cur = x1;
    for (const d of [...doors].sort((a, b) => a - b)) {
      if (d - 0.48 > cur) wall((cur + d - 0.48) / 2, z, d - 0.48 - cur, 0.16, h);
      // door frame + open door leaf
      for (const sd of [-1, 1]) put(g, rbox(0.09, 1.5, 0.22, 0.02), woodMat(TRIM), { at: [d + sd * 0.5, 0.75, z] });
      put(g, rbox(1.06, 0.09, 0.22, 0.02), woodMat(TRIM), { at: [d, 1.52, z] });
      const leaf = new THREE.Group(); leaf.position.set(d - 0.48, 0, z); leaf.rotation.y = -0.9; g.add(leaf);
      put(leaf, rbox(0.92, 1.48, 0.05, 0.02), woodMat("#c9a06a"), { at: [0.46, 0.74, 0] });
      for (const py of [1.08, 0.42]) put(leaf, rbox(0.62, 0.52, 0.02, 0.01), woodMat("#b98d5f"), { at: [0.46, py, 0.035], shadow: false });
      put(leaf, sph(0.045, 10, 8), paint("#d6a757", 0.35), { at: [0.82, 0.78, 0.06] });
      cur = d + 0.48;
    }
    if (x2 > cur) wall((cur + x2) / 2, z, x2 - cur, 0.16, h);
  };
  const windowOn = (x: number, z: number, ry: number, w = 1.5) => {
    const win = new THREE.Group(); win.position.set(x, 1.62, z); win.rotation.y = ry; g.add(win);
    put(win, rbox(w, 1.15, 0.06, 0.02), GLASS, { shadow: false });
    put(win, rbox(w + 0.12, 0.09, 0.1, 0.02), woodMat(TRIM), { at: [0, 0.62, 0] });
    put(win, rbox(w + 0.12, 0.09, 0.14, 0.02), woodMat(TRIM), { at: [0, -0.62, 0.02] });
    for (const sd of [-1, 1]) put(win, rbox(0.09, 1.3, 0.1, 0.02), woodMat(TRIM), { at: [sd * (w / 2 + 0.02), 0, 0] });
    put(win, rbox(0.05, 1.15, 0.08, 0.01), woodMat(TRIM), { at: [0, 0, 0] });
    put(win, rbox(w, 0.05, 0.08, 0.01), woodMat(TRIM), { at: [0, 0, 0] });
    // little curtains
    for (const sd of [-1, 1]) {
      put(win, rbox(0.3, 1.2, 0.04, 0.03), paint("#efe6d4", 0.98), { at: [sd * (w / 2 - 0.12), 0, 0.07] });
      put(win, rbox(0.1, 1.2, 0.03, 0.02), paint("#e2d5bc", 0.98), { at: [sd * (w / 2 - 0.3), 0, 0.075], shadow: false });
    }
  };
  const rug = (x: number, z: number, w: number, d: number, color: string, round = false) => {
    if (round) put(g, cyl(w / 2, w / 2, 0.03, 26), paint(color, 0.98), { at: [x, 0.015, z], shadow: false });
    else {
      put(g, rbox(w, 0.03, d, 0.04), paint(color, 0.98), { at: [x, 0.015, z], shadow: false });
      put(g, rbox(w - 0.34, 0.034, d - 0.34, 0.03), paint("#f3eee5", 0.98), { at: [x, 0.017, z], shadow: false });
      put(g, rbox(w - 0.52, 0.036, d - 0.52, 0.03), paint(color, 0.98), { at: [x, 0.018, z], shadow: false });
    }
  };
  const plant = (x: number, z: number, s = 1) => {
    put(g, cyl(0.16 * s, 0.12 * s, 0.3 * s, 12), paint("#c47a52", 0.9), { at: [x, 0.15 * s, z] });
    put(g, cyl(0.03, 0.04, 0.4 * s, 8), woodMat("#6a4a30"), { at: [x, 0.45 * s, z] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      put(g, sph(0.17 * s, 10, 8), paint(i % 2 ? "#6d9a62" : "#7fae72", 0.95),
        { at: [x + Math.cos(a) * 0.16 * s, (0.72 + (i % 3) * 0.1) * s, z + Math.sin(a) * 0.16 * s] });
    }
    solid(x, z, 0.45, 0.45);
  };
  const art = (x: number, y: number, z: number, ry: number, color: string) => {
    const a = new THREE.Group(); a.position.set(x, y, z); a.rotation.y = ry; g.add(a);
    put(a, rbox(0.72, 0.56, 0.04, 0.01), woodMat(TRIM), {});
    put(a, rbox(0.6, 0.44, 0.05, 0.01), paint(color, 0.9), { at: [0, 0, 0.005] });
    put(a, sph(0.11, 12, 9), paint("#fdf6ec", 0.9), { at: [-0.12, 0.08, 0.035], shadow: false });
    put(a, rbox(0.5, 0.1, 0.02, 0.01), paint("#7fae72", 0.95), { at: [0, -0.15, 0.035], shadow: false });
  };

  yield;
  /* ---- ground, the owners' floor below, the slab we stand on ---- */
  ground(g, 27, 21, "grass", [0, -2.82, 1.5]);
  ground(g, 13, 4.6, "pavement", [3.4, -2.8, 8.6]);
  yield;
  // ground-floor facade (the owners' home, closed to tenants)
  const below = new THREE.Group(); g.add(below);
  put(below, rbox(20.3, 2.7, 13.3, 0.05), paint("#e9dcc4", 0.92), { at: [0, -1.5, 0] });
  for (const x of [-8, -4.5, 4.5, 8]) {
    put(below, rbox(1.5, 1.15, 0.08, 0.02), new THREE.MeshStandardMaterial({
      color: "#ffe9b8", roughness: 0.4, emissive: new THREE.Color("#ffdf9e"), emissiveIntensity: 0.55,
    }), { at: [x, -1.45, 6.68], shadow: false });
    put(below, rbox(1.62, 0.09, 0.12, 0.02), woodMat(TRIM), { at: [x, -0.84, 6.68] });
    put(below, rbox(1.62, 0.09, 0.12, 0.02), woodMat(TRIM), { at: [x, -2.06, 6.68] });
  }
  put(below, rbox(1.1, 2.05, 0.1, 0.03), woodMat("#7a4a30"), { at: [-0.8, -1.78, 6.68] });
  put(below, sph(0.05, 10, 8), paint("#d6a757", 0.35), { at: [-0.42, -1.78, 6.76] });
  sign(below, "一樓主人家", 1.7, [-0.8, -0.55, 6.72], 0, "#fff8ec", "#7a4a30");
  yield;
  // slab + wooden floor of the rental floor
  put(g, rbox(20.7, 0.3, 13.7, 0.04), paint("#d9c8a8", 0.9), { at: [0, -0.16, 0] });
  // light oak plank floor, the same boards as downstairs
  const floorMat = new THREE.MeshStandardMaterial({
    color: "#d9b98a", roughness: 0.82, map: patternTexture("plank", true),
  });
  put(g, worldUvBox(new THREE.BoxGeometry(20.4, 0.04, 13.4), 20.4, 0.04, 13.4), floorMat, { at: [0, 0.0, 0], shadow: false });

  yield;
  /* ---- outside staircase: ground -> landing -> own front door ---- */
  const stairMat = paint("#b8a888", 0.85);
  const railMat = paint("#5b6b5a", 0.5);
  yield;
  // landing outside the front door
  put(g, rbox(2.3, 0.22, 1.5, 0.03), stairMat, { at: [0.8, -0.11, 7.35] });
  for (const [px, pz] of [[-0.2, 7.95], [1.8, 7.95]] as const)
    put(g, cyl(0.07, 0.09, 2.7, 10), railMat, { at: [px, -1.45, pz] });
  yield;
  // steps down eastwards to the street
  const STEPS = 14;
  for (let i = 0; i < STEPS; i++) {
    const x = 2.15 + i * 0.4;
    const y = -0.2 - i * 0.2;
    put(g, rbox(0.44, 0.14, 1.35, 0.02), i % 2 ? stairMat : paint("#c4b294", 0.85), { at: [x, y, 7.35] });
    put(g, rbox(0.44, 0.05, 1.35, 0.01), woodMat("#a97f4e"), { at: [x, y + 0.09, 7.35] });
  }
  yield;
  // stringer + railings both sides
  const slope = Math.atan2(2.8, 5.6);
  for (const sd of [-1, 1]) {
    const z = 7.35 + sd * 0.72;
    put(g, rbox(6.3, 0.16, 0.09, 0.02), railMat, { at: [4.85, -1.15, z], rot: [0, 0, -slope] });
    put(g, rbox(6.3, 0.07, 0.07, 0.02), woodMat("#8a5a3c"), { at: [4.85, -0.28, z], rot: [0, 0, -slope] });
    for (let i = 0; i <= 6; i++) {
      const x = 2.0 + i * 0.95;
      const yTop = -0.05 - (x - 2.0) * 0.5;
      put(g, cyl(0.035, 0.035, 0.95, 8), railMat, { at: [x, yTop - 0.45, z] });
    }
  }
  yield;
  // landing railing (west + south, gap where the stairs arrive)
  put(g, rbox(0.07, 0.07, 1.5, 0.02), woodMat("#8a5a3c"), { at: [-0.32, 0.92, 7.35] });
  put(g, rbox(1.15, 0.07, 0.07, 0.02), woodMat("#8a5a3c"), { at: [0.28, 0.92, 8.08] });
  for (let i = 0; i < 4; i++) put(g, cyl(0.032, 0.032, 0.92, 8), railMat, { at: [-0.32, 0.46, 6.75 + i * 0.42] });
  for (let i = 0; i < 3; i++) put(g, cyl(0.032, 0.032, 0.92, 8), railMat, { at: [-0.25 + i * 0.5, 0.46, 8.08] });
  yield;
  // porch light, mailbox, rental sign at the foot of the stairs
  put(g, sph(0.11, 12, 9), LAMP, { at: [1.75, 1.95, 6.62], shadow: false });
  put(g, rbox(0.5, 0.36, 0.3, 0.03), paint("#61805a", 0.6), { at: [8.15, -1.75, 7.9] });
  put(g, cyl(0.04, 0.05, 1.0, 8), woodMat(TRIM), { at: [8.15, -2.3, 7.9] });
  sign(g, "二樓出租", 1.5, [8.15, -1.28, 7.9], 0, "#61805a", "#fdf6ec");
  sign(g, "獨立出入口", 1.5, [0.8, 2.25, 6.6], 0, "#41603b", "#fdf6ec");
  const street = new THREE.Group(); street.position.y = -2.82; g.add(street);
  tree(street, -9.5, 8.6, 1.05); tree(street, 11.2, 6.8, 0.9); tree(street, -11.6, 2.5, 0.95);
  bush(street, -5.5, 7.6, 0.9); bush(street, 6.2, 9.6, 0.85); bush(street, 10.6, 9.8, 0.8);
  lampPost(street, 9.3, 9.9); lampPost(street, -7.8, 9.9);

  yield;
  /* ---- perimeter walls (north/west tall, south/east dollhouse-low) ---- */
  wall(0, -6.58, 20.3, 0.16, 2.6, WALL);
  wall(-10.08, 0, 0.16, 13.3, 2.6, WALL);
  wall(10.08, 0, 0.16, 13.3, 1.05, WALL);
  wallX(-10.15, 0.28, 6.58, [], 1.05);
  wallX(1.32, 10.15, 6.58, [], 1.05);
  yield;
  // front door, open inwards
  for (const sd of [-1, 1]) put(g, rbox(0.1, 1.95, 0.24, 0.02), woodMat(TRIM), { at: [0.8 + sd * 0.55, 0.98, 6.58] });
  put(g, rbox(1.2, 0.1, 0.24, 0.02), woodMat(TRIM), { at: [0.8, 2.0, 6.58] });
  const front = new THREE.Group(); front.position.set(0.28, 0, 6.58); front.rotation.y = 0.85; g.add(front);
  put(front, rbox(1.0, 1.92, 0.06, 0.02), paint("#41603b", 0.6), { at: [0.5, 0.96, 0] });
  put(front, rbox(0.55, 0.6, 0.03, 0.01), GLASS, { at: [0.5, 1.45, 0.04], shadow: false });
  put(front, sph(0.05, 10, 8), paint("#d6a757", 0.35), { at: [0.9, 0.98, 0.07] });
  sign(front, "二樓", 0.62, [0.5, 1.02, 0.06], 0, "#fdf6ec", "#41603b");
  for (const x of [-8.1, -4.3, -0.5, 3.1, 7.3]) windowOn(x, -6.46, 0, x === 7.3 ? 2.0 : 1.5);
  windowOn(-9.96, -4.4, PI / 2); windowOn(-9.96, 0.2, PI / 2); windowOn(-9.96, 4.5, PI / 2);
  yield;
  // ceiling beams + light strips (no roof: dollhouse view stays open)
  for (const z of [-4.4, 0.1, 4.5]) put(g, rbox(20.2, 0.14, 0.2, 0.02), woodMat("#a97f4e"), { at: [0, 2.68, z] });
  for (const x of [-6, 0, 6]) for (const z of [-4.4, 0.1, 4.5]) {
    put(g, cyl(0.014, 0.014, 0.42, 6), paint("#8a6f52", 0.7), { at: [x, 2.48, z], shadow: false });
    put(g, sph(0.3, 18, 13), LAMP, { at: [x, 2.18, z], scale: [1, 0.86, 1], shadow: false });
  }

  yield;
  /* ---- internal walls ---- */
  wallX(-10, 10, -2.4, [-8.1, -4.3, -0.5, 3.1, 7.3]);
  for (const x of [-6.2, -2.4, 1.4, 4.6]) wall(x, -4.45, 0.16, 4.1);
  wallX(-10, -0.6, 2.6, [-7.8, -4.2, -1.7]);
  for (const x of [-5.6, -2.8, -0.6]) wall(x, 4.55, 0.16, 3.9);

  yield;
  /* ---- bedroom furniture ---- */
  const bedroom = (cx: number, cz: number, name: string, blanket: string, flip = false) => {
    const s = flip ? -1 : 1;
    const bedZ = cz - s * 1.15;
    /* Bed shifted west and the wardrobe turned against the east wall, so
       a clear walkway runs between the bed foot and the wardrobe. */
    const bx = cx - 0.25;
    // bed with headboard, mattress, blanket, two pillows
    put(g, rbox(0.12, 0.95, 1.55, 0.04), woodMat("#8a5a3c"), { at: [bx - 0.88, 0.58, bedZ] }); // headboard flush with the bed head
    put(g, rbox(1.7, 0.32, 1.5, 0.05), woodMat("#a97f4e"), { at: [bx, 0.24, bedZ] });
    put(g, rbox(1.62, 0.18, 1.42, 0.06), paint("#fdf6ec", 0.95), { at: [bx, 0.47, bedZ] });
    put(g, rbox(1.15, 0.13, 1.46, 0.06), paint(blanket, 0.98), { at: [bx + 0.22, 0.55, bedZ] });
    put(g, rbox(0.5, 0.07, 1.5, 0.04), paint("#efe6d4", 0.98), { at: [bx + 0.58, 0.62, bedZ] }); // folded throw
    for (let i = 0; i < 6; i++) // oak slats on the headboard
      put(g, rbox(0.04, 0.85, 0.09, 0.015), woodMat("#c9a06a"), { at: [bx - 0.8, 0.6, bedZ - 0.62 + i * 0.25], shadow: false });
    for (const sd of [-1, 1])
      put(g, rbox(0.42, 0.13, 0.58, 0.06), paint("#fdf8ec", 0.95), { at: [bx - 0.55, 0.6, bedZ + sd * 0.37], rot: [0, 0, 0.1] });
    put(g, rbox(0.3, 0.3, 0.12, 0.06), paint(blanket, 0.98), { at: [bx - 0.28, 0.66, bedZ - 0.3], rot: [0.2, 0, 0.15] });
    put(g, rbox(0.3, 0.3, 0.12, 0.06), paint("#c47a52", 0.98), { at: [bx - 0.28, 0.66, bedZ + 0.32], rot: [-0.2, 0, 0.15] });
    solid(bx, bedZ, 1.85, 1.65);
    // bedside table + lamp + book
    const nx = bx - 0.85, nz = bedZ + s * 1.05;
    put(g, rbox(0.5, 0.5, 0.45, 0.03), woodMat("#c9a06a"), { at: [nx, 0.25, nz] });
    put(g, cyl(0.035, 0.06, 0.34, 9), paint("#8a8f96", 0.5), { at: [nx, 0.67, nz] });
    put(g, cyl(0.1, 0.13, 0.16, 14), LAMP, { at: [nx, 0.9, nz], shadow: false });
    put(g, rbox(0.24, 0.04, 0.17, 0.01), paint("#b34f38", 0.85), { at: [nx + 0.12, 0.53, nz + 0.1], rot: [0, 0.4, 0] });
    solid(nx, nz, 0.6, 0.55);
    // wardrobe flat against the east wall, doors facing the walkway
    const wx = cx + 1.6, wz = bedZ;
    put(g, rbox(0.55, 1.95, 1.15, 0.03), woodMat("#b98d5f"), { at: [wx, 0.98, wz] });
    for (const sd of [-1, 1]) {
      put(g, rbox(0.04, 1.78, 0.5, 0.015), woodMat("#c9a06a"), { at: [wx - 0.29, 0.98, wz + sd * 0.27] });
      for (let i = 0; i < 4; i++) // rattan slats on the wardrobe doors
        put(g, rbox(0.02, 1.6, 0.05, 0.008), woodMat("#a97f4e"), { at: [wx - 0.32, 0.98, wz + sd * 0.27 - 0.16 + i * 0.11], shadow: false });
      put(g, cyl(0.02, 0.02, 0.3, 7), paint("#d6a757", 0.35), { at: [wx - 0.33, 1.0, wz + sd * 0.07] });
    }
    solid(wx, wz, 0.7, 1.3);
    // desk, chair, laptop, mug
    const dx = cx + 1.15, dz = cz + s * 1.15;
    put(g, rbox(1.25, 0.07, 0.6, 0.02), woodMat("#c9a06a"), { at: [dx, 0.74, dz] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, rbox(0.06, 0.72, 0.06, 0.015), woodMat(TRIM), { at: [dx + sx * 0.55, 0.36, dz + sz * 0.24] });
    put(g, rbox(0.52, 0.36, 0.03, 0.01), paint("#2e2c34", 0.4), { at: [dx - 0.1, 0.97, dz - s * 0.12], rot: [-s * 0.14, 0, 0] });
    put(g, rbox(0.46, 0.3, 0.012, 0.005), new THREE.MeshStandardMaterial({
      color: "#cfe6f2", roughness: 0.3, emissive: new THREE.Color("#9fc8dd"), emissiveIntensity: 0.5,
    }), { at: [dx - 0.1, 0.97, dz - s * 0.1], rot: [-s * 0.14, 0, 0], shadow: false });
    put(g, rbox(0.52, 0.025, 0.34, 0.008), paint("#3a3f44", 0.5), { at: [dx - 0.1, 0.79, dz + s * 0.05] });
    put(g, cyl(0.05, 0.042, 0.1, 12), paint("#b34f38", 0.6), { at: [dx + 0.38, 0.83, dz] });
    solid(dx, dz, 1.4, 0.75);
    const chx = dx - 0.1, chz = dz + s * 0.62;
    put(g, rbox(0.46, 0.07, 0.44, 0.03), paint("#7a9a8a", 0.95), { at: [chx, 0.46, chz] });
    put(g, rbox(0.46, 0.55, 0.07, 0.03), paint("#7a9a8a", 0.95), { at: [chx, 0.78, chz + s * 0.2], rot: [s * 0.1, 0, 0] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(g, cyl(0.025, 0.025, 0.46, 7), woodMat(TRIM), { at: [chx + sx * 0.18, 0.23, chz + sz * 0.17] });
    solid(chx, chz, 0.55, 0.55);
    rug(cx - 0.45, cz + s * 0.55, 2.1, 1.25, blanket);
    // split-system air conditioner high on the wall: casing, louvres, display
    const ac = new THREE.Group();
    ac.position.set(cx + 1.05, 2.28, cz - s * 1.9); ac.rotation.y = flip ? PI : 0; g.add(ac);
    put(ac, rbox(1.05, 0.32, 0.24, 0.07), ENAMEL, {});
    put(ac, rbox(0.95, 0.05, 0.03, 0.01), paint("#dfe3e6", 0.5), { at: [0, -0.1, 0.12], rot: [0.5, 0, 0] });
    for (let i = 0; i < 3; i++)
      put(ac, rbox(0.9, 0.018, 0.015, 0.005), paint("#b9c0c6", 0.6), { at: [0, 0.02 + i * 0.05, 0.125], shadow: false });
    put(ac, rbox(0.16, 0.07, 0.015, 0.005), DISPLAY, { at: [0.34, 0.05, 0.125], shadow: false });
    put(ac, sph(0.016, 8, 7), new THREE.MeshStandardMaterial({
      color: "#7fe08a", emissive: new THREE.Color("#4cc95e"), emissiveIntensity: 1.2,
    }), { at: [-0.42, 0.05, 0.125], shadow: false });
    sign(g, name, 0.72, [cx, 1.72, cz - s * 1.98], flip ? PI : 0, "#c9a06a", "#fdf6ec");
    art(cx - 1.25, 1.65, cz - s * 1.98, flip ? PI : 0, blanket);
  };
  bedroom(-8.1, -4.45, "房一", "#9db98f");
  bedroom(-4.3, -4.45, "房二", "#c47a52");
  bedroom(-0.5, -4.45, "房三", "#d9c8a8");
  bedroom(7.3, -4.45, "房四", "#8fa3a8");
  bedroom(-7.8, 4.55, "房五", "#e5d9c3", true);
  yield;
  // 房四 extra: reading armchair + bookshelf
  put(g, rbox(0.78, 0.42, 0.72, 0.09), paint("#b98d5f", 0.98), { at: [9.35, 0.3, -3.3] });
  put(g, rbox(0.78, 0.62, 0.16, 0.07), paint("#c9a06a", 0.98), { at: [9.35, 0.68, -3.62], rot: [-0.12, 0, 0] });
  solid(9.35, -3.35, 0.95, 0.9);
  plant(5.35, -5.9, 0.9); plant(-9.5, 5.9, 0.85);

  yield;
  /* ---- bathrooms ---- */
  const bathroom = (cx: number, cz: number, name: string, flip = false) => {
    const s = flip ? -1 : 1;
    put(g, worldUvBox(new THREE.BoxGeometry(3.0, 0.035, 3.85), 3.0, 0.035, 3.85),
      new THREE.MeshStandardMaterial({ color: "#b9c8ba", roughness: 0.55, map: patternTexture("tile", true) }),
      { at: [cx, 0.02, cz], shadow: false });
    // toilet
    const tx = cx - 1.05, tz = cz - s * 1.45;
    put(g, rbox(0.52, 0.62, 0.2, 0.04), ENAMEL, { at: [tx, 0.62, tz - s * 0.28] });
    put(g, rbox(0.56, 0.05, 0.24, 0.02), ENAMEL, { at: [tx, 0.95, tz - s * 0.28] }); // cistern lid
    put(g, cyl(0.055, 0.055, 0.025, 14), CHROME, { at: [tx, 0.99, tz - s * 0.28] }); // flush button
    put(g, cyl(0.26, 0.19, 0.42, 16), ENAMEL, { at: [tx, 0.21, tz] });
    put(g, torus(0.23, 0.05, 8, 20), paint("#f3eee5", 0.5), { at: [tx, 0.45, tz], rot: [PI / 2, 0, 0] });
    put(g, cyl(0.24, 0.24, 0.035, 20), ENAMEL, { at: [tx, 0.5, tz + s * 0.03] }); // closed seat lid
    for (const sd of [-1, 1]) put(g, cyl(0.03, 0.03, 0.05, 9), CHROME, { at: [tx + sd * 0.14, 0.5, tz - s * 0.2] });
    put(g, cyl(0.09, 0.09, 0.12, 12), paint("#ffffff", 0.8), { at: [tx + 0.42, 0.72, tz - s * 0.2], rot: [0, 0, PI / 2] });
    solid(tx, tz, 0.7, 0.85);
    // basin vanity + mirror + tap
    const bx = cx + 0.15, bz = cz - s * 1.6;
    put(g, rbox(1.15, 0.72, 0.52, 0.03), woodMat("#b98d5f"), { at: [bx, 0.36, bz] });
    put(g, rbox(1.22, 0.07, 0.58, 0.02), paint("#ffffff", 0.3), { at: [bx, 0.76, bz] });
    put(g, cyl(0.24, 0.17, 0.14, 18), paint("#ffffff", 0.3), { at: [bx, 0.84, bz] });
    put(g, cyl(0.045, 0.055, 0.06, 12), CHROME, { at: [bx, 0.82, bz - s * 0.2] }); // tap base
    put(g, cyl(0.026, 0.026, 0.3, 10), CHROME, { at: [bx, 0.99, bz - s * 0.2] });
    put(g, cyl(0.022, 0.022, 0.26, 10), CHROME, { at: [bx, 1.13, bz - s * 0.09], rot: [PI / 2, 0, 0] });
    put(g, cyl(0.026, 0.026, 0.07, 10), CHROME, { at: [bx, 1.09, bz + s * 0.03] }); // aerator
    put(g, rbox(0.16, 0.025, 0.05, 0.01), CHROME, { at: [bx + 0.1, 1.16, bz - s * 0.2], rot: [0, 0, -0.18] }); // lever
    put(g, cyl(0.035, 0.035, 0.02, 12), CHROME, { at: [bx, 0.9, bz + s * 0.05] }); // drain
    put(g, rbox(0.85, 1.0, 0.04, 0.02), new THREE.MeshStandardMaterial({ color: "#d7ecf2", roughness: 0.08, metalness: 0.35 }),
      { at: [bx, 1.62, bz - s * 0.3], shadow: false });
    put(g, rbox(0.92, 1.07, 0.03, 0.015), woodMat(TRIM), { at: [bx, 1.62, bz - s * 0.32] });
    for (const [ox, c] of [[-0.42, "#7fb3b0"], [0.45, "#e8a0b4"]] as const)
      put(g, cyl(0.045, 0.045, 0.2, 10), paint(c, 0.6), { at: [bx + ox, 0.9, bz - s * 0.18] });
    solid(bx, bz, 1.35, 0.7);
    // shower with glass, head, tray
    const sx = cx + 1.08, sz = cz + s * 0.85;
    put(g, rbox(1.05, 0.09, 1.7, 0.03), paint("#ffffff", 0.4), { at: [sx, 0.045, sz] });
    put(g, rbox(0.04, 1.7, 1.7, 0.01), GLASS, { at: [sx - 0.55, 0.95, sz], shadow: false });
    put(g, rbox(1.05, 1.7, 0.04, 0.01), GLASS, { at: [sx, 0.95, sz + s * 0.87], shadow: false });
    put(g, cyl(0.025, 0.025, 1.5, 8), CHROME, { at: [sx + 0.42, 1.15, sz - s * 0.7] });
    put(g, cyl(0.13, 0.16, 0.06, 16), CHROME, { at: [sx + 0.3, 1.92, sz - s * 0.55] }); // rain head
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      put(g, sph(0.014, 6, 5), RUBBER, { at: [sx + 0.3 + Math.cos(a) * 0.09, 1.885, sz - s * 0.55 + Math.sin(a) * 0.09], shadow: false });
    }
    put(g, torus(0.3, 0.018, 7, 22), STEEL, { at: [sx + 0.4, 0.85, sz - s * 0.45], rot: [0, PI / 2, 0] }); // hose loop
    put(g, cyl(0.035, 0.045, 0.22, 10), CHROME, { at: [sx + 0.4, 1.28, sz - s * 0.28], rot: [s * 0.5, 0, 0] }); // hand shower
    put(g, cyl(0.07, 0.07, 0.05, 14), CHROME, { at: [sx + 0.44, 1.05, sz - s * 0.62], rot: [0, 0, PI / 2] }); // mixer
    put(g, sph(0.032, 9, 7), paint("#c94f4f", 0.4), { at: [sx + 0.4, 1.16, sz - s * 0.62] });
    put(g, cyl(0.06, 0.06, 0.02, 14), CHROME, { at: [sx, 0.1, sz] }); // drain
    for (const [oz, c] of [[-0.55, "#7fb3b0"], [-0.35, "#e8a0b4"]] as const) // shampoo bottles
      put(g, cyl(0.045, 0.045, 0.2, 10), paint(c, 0.55), { at: [sx + 0.4, 0.2, sz + s * oz] });
    solid(sx, sz, 1.25, 1.9);
    // towel rail + towels, bath mat
    put(g, cyl(0.022, 0.022, 0.85, 8), paint("#c8ccd2", 0.3), { at: [cx - 1.35, 1.25, cz + s * 0.6], rot: [PI / 2, 0, 0] });
    for (const [oz, c] of [[-0.22, "#e5d9c3"], [0.22, "#9db98f"]] as const)
      put(g, rbox(0.05, 0.72, 0.34, 0.02), paint(c, 0.98), { at: [cx - 1.35, 0.9, cz + s * 0.6 + oz] });
    rug(cx - 0.3, cz + s * 0.4, 1.15, 0.65, "#cdd8c2");
    sign(g, name, 0.8, [cx, 2.05, cz - s * 1.98], flip ? PI : 0, "#c9a06a", "#fdf6ec");
  };
  bathroom(3.0, -4.45, "衛浴一");
  bathroom(-4.2, 4.55, "衛浴二", true);

  yield;
  /* ---- laundry corner ---- */
  put(g, worldUvBox(new THREE.BoxGeometry(2.0, 0.035, 3.85), 2.0, 0.035, 3.85),
    new THREE.MeshStandardMaterial({ color: "#d8cfba", roughness: 0.6, map: patternTexture("tile", true) }),
    { at: [-1.7, 0.02, 4.55], shadow: false });
  const machine = (x: number, z: number, label: string, ring: string) => {
    put(g, rbox(0.78, 1.02, 0.72, 0.05), ENAMEL, { at: [x, 0.51, z] });
    put(g, rbox(0.8, 0.04, 0.74, 0.015), paint("#e3e7ea", 0.4), { at: [x, 1.04, z] }); // top panel
    put(g, torus(0.28, 0.05, 10, 26), paint(ring, 0.35), { at: [x, 0.52, z - 0.37] }); // door ring
    put(g, torus(0.235, 0.028, 8, 24), RUBBER, { at: [x, 0.52, z - 0.355] }); // rubber seal
    put(g, cyl(0.23, 0.23, 0.04, 24), new THREE.MeshStandardMaterial({
      color: "#5d7d8c", roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.82,
    }), { at: [x, 0.52, z - 0.35], rot: [PI / 2, 0, 0], shadow: false });
    // laundry visible through the door glass
    put(g, sph(0.13, 12, 9), paint("#e5d9c3", 0.98), { at: [x - 0.07, 0.44, z - 0.3], shadow: false });
    put(g, sph(0.11, 12, 9), paint("#9db98f", 0.98), { at: [x + 0.09, 0.47, z - 0.3], shadow: false });
    put(g, rbox(0.05, 0.16, 0.04, 0.01), STEEL, { at: [x - 0.31, 0.52, z - 0.37] }); // hinge
    put(g, rbox(0.66, 0.15, 0.03, 0.01), BLACK_GLASS, { at: [x, 0.92, z - 0.37] }); // control panel
    put(g, rbox(0.2, 0.09, 0.012, 0.005), paint("#dfe3e6", 0.45), { at: [x - 0.24, 0.92, z - 0.39], shadow: false }); // detergent drawer
    put(g, cyl(0.052, 0.052, 0.055, 16), STEEL, { at: [x + 0.02, 0.92, z - 0.39], rot: [PI / 2, 0, 0] }); // programme dial
    put(g, rbox(0.012, 0.035, 0.012, 0.003), paint("#2e2c34", 0.5), { at: [x + 0.02, 0.955, z - 0.42], shadow: false });
    put(g, rbox(0.17, 0.075, 0.012, 0.005), DISPLAY, { at: [x + 0.24, 0.92, z - 0.39], shadow: false }); // time display
    for (const sd of [-1, 1]) put(g, cyl(0.04, 0.05, 0.06, 10), RUBBER, { at: [x + sd * 0.3, 0.03, z - 0.28] }); // feet
    sign(g, label, 0.72, [x, 1.28, z - 0.4], PI, "#fff8ec", "#41603b");
    solid(x, z, 0.95, 0.9);
  };
  machine(-2.15, 5.95, "洗衣機", "#5b7fa6");
  machine(-1.25, 5.95, "烘乾機", "#b98d5f");
  yield;
  // shelf with detergent, basket of clothes, drying rack
  put(g, rbox(1.9, 0.06, 0.4, 0.02), woodMat("#c9a06a"), { at: [-1.7, 1.62, 6.32] });
  for (const [ox, c] of [[-0.7, "#5b7fa6"], [-0.35, "#e8a0b4"], [0.05, "#f2c14e"], [0.45, "#7fae72"]] as const) {
    put(g, rbox(0.2, 0.34, 0.16, 0.03), paint(c, 0.7), { at: [-1.7 + ox, 1.82, 6.32] });
    put(g, cyl(0.045, 0.045, 0.08, 10), paint("#fdf6ec", 0.7), { at: [-1.7 + ox, 2.03, 6.32] });
  }
  put(g, cyl(0.34, 0.27, 0.5, 16), paint("#d9c8a8", 0.9), { at: [-2.25, 0.25, 3.55] });
  put(g, sph(0.24, 12, 9), paint("#e5d9c3", 0.98), { at: [-2.3, 0.55, 3.5] });
  put(g, sph(0.2, 12, 9), paint("#9db98f", 0.98), { at: [-2.12, 0.58, 3.66] });
  solid(-2.25, 3.55, 0.8, 0.8);
  const rack = new THREE.Group(); rack.position.set(-1.05, 0, 3.7); rack.rotation.y = 0.25; g.add(rack);
  for (const sd of [-1, 1]) {
    put(rack, cyl(0.025, 0.025, 1.35, 8), paint("#c8ccd2", 0.35), { at: [sd * 0.55, 0.68, 0], rot: [0, 0, sd * 0.18] });
    put(rack, cyl(0.025, 0.025, 1.35, 8), paint("#c8ccd2", 0.35), { at: [sd * 0.55, 0.68, 0.45], rot: [0, 0, sd * 0.18] });
  }
  for (let i = 0; i < 4; i++)
    put(rack, cyl(0.018, 0.018, 1.15, 7), paint("#c8ccd2", 0.35), { at: [0, 1.28 - i * 0.04, i * 0.15], rot: [0, 0, PI / 2] });
  for (const [ox, c] of [[-0.32, "#ffffff"], [0.05, "#f6c9d4"], [0.38, "#a9cbd9"]] as const)
    put(rack, rbox(0.34, 0.62, 0.035, 0.02), paint(c, 0.98), { at: [ox, 0.95, 0.12] });
  solid(-1.05, 3.85, 1.35, 0.85);
  sign(g, "洗衣區", 0.8, [-1.7, 2.15, 6.46], PI, "#c9a06a", "#fdf6ec");

  yield;
  /* ---- entry hall ---- */
  rug(0.8, 5.35, 1.7, 1.15, "#9db98f");
  put(g, rbox(1.25, 0.95, 0.38, 0.03), woodMat("#b98d5f"), { at: [-0.15, 0.48, 6.28] });
  for (let i = 0; i < 3; i++) put(g, rbox(1.1, 0.05, 0.3, 0.01), woodMat(TRIM), { at: [-0.15, 0.28 + i * 0.3, 6.06] });
  for (const [ox, c] of [[-0.35, "#b34f38"], [0.05, "#5b7fa6"], [0.42, "#f2c14e"]] as const)
    put(g, rbox(0.26, 0.1, 0.34, 0.04), paint(c, 0.8), { at: [-0.15 + ox, 1.0, 6.28] });
  solid(-0.15, 6.28, 1.4, 0.55);
  for (let i = 0; i < 4; i++) {
    put(g, cyl(0.025, 0.025, 0.22, 7), woodMat(TRIM), { at: [1.95, 1.55, 5.6 + i * 0.28], rot: [0, 0, PI / 2] });
  }
  put(g, rbox(0.36, 0.85, 0.14, 0.05), paint("#7a9a8a", 0.98), { at: [1.98, 1.05, 5.85] });
  put(g, rbox(0.36, 0.8, 0.14, 0.05), paint("#e8a0b4", 0.98), { at: [1.98, 1.08, 6.3] });
  sign(g, "玄關", 0.7, [0.8, 2.05, 6.46], PI, "#c9a06a", "#fdf6ec");

  yield;
  /* ---- living room ---- */
  rug(-4.6, -0.15, 5.6, 3.4, "#e5ede0");
  rug(-4.6, -0.15, 4.6, 2.6, "#f3eee5");
  const sofa = (x: number, z: number, ry: number, color: string) => {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
    put(s, rbox(2.5, 0.5, 1.0, 0.1), paint(color, 0.98), { at: [0, 0.42, 0] });
    put(s, rbox(2.5, 0.75, 0.24, 0.09), paint(color, 0.98), { at: [0, 0.85, -0.42], rot: [-0.1, 0, 0] });
    for (const sd of [-1, 1]) put(s, rbox(0.28, 0.62, 1.0, 0.09), paint(color, 0.98), { at: [sd * 1.18, 0.66, 0] });
    for (const sd of [-1, 1]) put(s, rbox(1.02, 0.18, 0.82, 0.07), paint("#fdf6ec", 0.98), { at: [sd * 0.55, 0.68, 0.05] });
    for (const [ox, c] of [[-0.85, "#9db98f"], [0.85, "#c47a52"]] as const)
      put(s, rbox(0.42, 0.42, 0.14, 0.07), paint(c, 0.98), { at: [ox, 0.88, -0.22], rot: [-0.25, 0, 0.12] });
    solid(x, z, ry === 0 || ry === PI ? 2.8 : 1.3, ry === 0 || ry === PI ? 1.3 : 2.8);
  };
  sofa(-4.6, 1.3, PI, "#efe6d4");
  sofa(-8.9, 0.1, PI / 2, "#e5d9c3");
  put(g, rbox(0.7, 0.06, 1.05, 0.03), paint("#c47a52", 0.98), { at: [-5.75, 0.72, 1.25], rot: [0, 0.15, 0.06] }); // throw over the arm
  yield;
  // coffee table with tea set and magazines
  put(g, rbox(1.5, 0.08, 0.8, 0.03), woodMat("#a97f4e"), { at: [-4.6, 0.42, -0.1] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    put(g, rbox(0.07, 0.42, 0.07, 0.015), woodMat(TRIM), { at: [-4.6 + sx * 0.65, 0.21, -0.1 + sz * 0.3] });
  put(g, cyl(0.16, 0.12, 0.16, 14), paint("#7fb3b0", 0.5), { at: [-4.95, 0.54, -0.2] });
  for (const ox of [-0.35, 0.05]) put(g, cyl(0.055, 0.045, 0.08, 12), paint("#ffffff", 0.5), { at: [-4.6 + ox, 0.5, 0.07] });
  put(g, rbox(0.42, 0.035, 0.3, 0.01), paint("#b34f38", 0.85), { at: [-4.15, 0.48, -0.3], rot: [0, 0.35, 0] });
  put(g, rbox(0.38, 0.03, 0.27, 0.01), paint("#5b7fa6", 0.85), { at: [-4.12, 0.51, -0.28], rot: [0, 0.15, 0] });
  solid(-4.6, -0.1, 1.7, 1.0);
  yield;
  // TV on its stand flat against the west wall, facing the side sofa:
  // the north corridor and every bedroom door stay completely clear
  const tv = new THREE.Group(); tv.position.set(-9.78, 0, 0.1); tv.rotation.y = PI / 2; g.add(tv);
  put(tv, rbox(2.2, 0.5, 0.45, 0.03), woodMat("#8a5a3c"), { at: [0, 0.25, 0] });
  for (const sd of [-1, 1]) // cabinet doors with handles
    put(tv, rbox(0.03, 0.03, 0.03, 0.008), CHROME, { at: [sd * 0.12, 0.42, 0.24] });
  put(tv, rbox(1.5, 0.09, 0.09, 0.035), BLACK_GLASS, { at: [0, 0.57, 0.05] }); // soundbar
  for (let i = 0; i < 9; i++)
    put(tv, sph(0.016, 7, 6), RUBBER, { at: [-0.6 + i * 0.15, 0.57, 0.098], shadow: false });
  put(tv, rbox(0.34, 0.05, 0.24, 0.015), BLACK_GLASS, { at: [0, 0.53, -0.03] }); // TV foot
  put(tv, rbox(0.09, 0.22, 0.05, 0.01), BLACK_GLASS, { at: [0, 0.66, -0.05] }); // neck
  put(tv, rbox(1.95, 1.12, 0.07, 0.02), BLACK_GLASS, { at: [0, 1.28, -0.03] });
  put(tv, sph(0.014, 7, 6), new THREE.MeshStandardMaterial({
    color: "#ff8a7a", emissive: new THREE.Color("#e5533d"), emissiveIntensity: 1.1,
  }), { at: [0.88, 0.76, 0.01], shadow: false }); // power LED
  put(g, rbox(0.07, 0.025, 0.2, 0.01), BLACK_GLASS, { at: [-4.25, 0.48, 0.03], rot: [0, 0.4, 0] }); // remote
  put(tv, rbox(1.82, 1.0, 0.02, 0.01), new THREE.MeshStandardMaterial({
    color: "#8fc3d9", roughness: 0.25, emissive: new THREE.Color("#6fa8c4"), emissiveIntensity: 0.45,
  }), { at: [0, 1.28, 0.01], shadow: false });
  put(tv, sph(0.16, 12, 9), paint("#fdf3c8", 0.8), { at: [-0.55, 1.52, 0.03], shadow: false });
  put(tv, rbox(1.7, 0.32, 0.015, 0.01), paint("#7fae72", 0.9), { at: [0, 0.95, 0.03], shadow: false });
  solid(-9.78, 0.1, 0.65, 2.4);
  yield;
  // bookshelf, floor lamp, plants, wall art
  const shelf = new THREE.Group(); shelf.position.set(-6.2, 0, -2.16); g.add(shelf);
  put(shelf, rbox(1.5, 1.9, 0.34, 0.03), woodMat("#b98d5f"), { at: [0, 0.95, 0] });
  const bookCols = ["#b34f38", "#61805a", "#c9a06a", "#8fa3a8", "#d9c8a8", "#7a6a58"];
  for (let r = 0; r < 3; r++) {
    put(shelf, rbox(1.34, 0.05, 0.3, 0.01), woodMat(TRIM), { at: [0, 0.45 + r * 0.55, 0.04] });
    for (let i = 0; i < 7; i++)
      put(shelf, rbox(0.09, 0.36 + (i % 3) * 0.05, 0.22, 0.01), paint(bookCols[(r * 7 + i) % 6]!, 0.9),
        { at: [-0.55 + i * 0.17, 0.68 + r * 0.55, 0.06], rot: [0, 0, i === 6 ? -0.16 : 0] });
  }
  solid(-6.2, -2.16, 1.7, 0.55);
  put(g, cyl(0.16, 0.2, 0.05, 14), paint("#8a8f96", 0.5), { at: [-1.35, 0.03, 1.9] });
  put(g, cyl(0.028, 0.028, 1.5, 8), paint("#8a8f96", 0.5), { at: [-1.35, 0.8, 1.9] });
  put(g, sph(0.27, 16, 12), LAMP, { at: [-1.35, 1.66, 1.9], scale: [1, 0.88, 1], shadow: false });
  solid(-1.35, 1.9, 0.5, 0.5);
  plant(-9.45, 2.05, 1.15); plant(-2.45, -2.02, 0.95);
  art(-7.6, 1.8, -2.28, 0, "#cdd8c2"); art(-1.7, 1.8, -2.28, 0, "#e8d5b5");
  sign(g, "客廳", 0.8, [-4.6, 2.2, -2.28], 0, "#c9a06a", "#fdf6ec");

  yield;
  /* ---- kitchen + dining (east, open plan) ---- */
  rug(6.4, 4.55, 4.6, 0.95, "#cdd8c2"); // runner in front of the south run
  const counter = (x: number, z: number, w: number, d: number, sage = false) => {
    put(g, rbox(w, 0.88, d, 0.03), paint(sage ? "#9db98f" : "#f3eee5", 0.85), { at: [x, 0.44, z] });
    put(g, rbox(w + 0.06, 0.07, d + 0.06, 0.02), woodMat("#c9a06a"), { at: [x, 0.92, z] });
    solid(x, z, w + 0.15, d + 0.15);
  };
  counter(9.55, 1.2, 0.85, 6.4);       // east run
  counter(6.4, 6.05, 5.4, 0.85);       // south run
  yield;
  // induction cooktop + oven below, pots on top
  put(g, rbox(0.7, 0.04, 0.85, 0.015), BLACK_GLASS, { at: [9.55, 0.97, 0.2] });
  for (const [ox, oz, r] of [[-0.16, -0.2, 0.13], [0.16, 0.18, 0.16], [-0.16, 0.22, 0.1], [0.17, -0.22, 0.11]] as const) {
    put(g, torus(r, 0.008, 6, 24), paint("#8a8f96", 0.5), { at: [9.55 + ox, 0.995, 0.2 + oz], rot: [PI / 2, 0, 0], shadow: false });
  }
  put(g, rbox(0.16, 0.07, 0.012, 0.005), DISPLAY, { at: [9.55, 0.995, 0.56], rot: [-PI / 2, 0, 0], shadow: false });
  put(g, rbox(0.04, 0.72, 0.82, 0.02), STEEL, { at: [9.1, 0.48, 0.2] }); // oven door
  put(g, rbox(0.02, 0.42, 0.6, 0.01), BLACK_GLASS, { at: [9.075, 0.46, 0.2], shadow: false }); // oven window
  put(g, cyl(0.022, 0.022, 0.74, 10), CHROME, { at: [9.04, 0.8, 0.2], rot: [PI / 2, 0, 0] }); // oven handle
  for (let i = 0; i < 4; i++)
    put(g, cyl(0.032, 0.032, 0.045, 12), BLACK_GLASS, { at: [9.08, 0.9, -0.08 + i * 0.19], rot: [0, 0, PI / 2] }); // knobs
  put(g, cyl(0.17, 0.15, 0.2, 18), STEEL, { at: [9.71, 1.11, 0.38] });
  put(g, cyl(0.18, 0.18, 0.04, 18), STEEL, { at: [9.71, 1.23, 0.38] });
  put(g, sph(0.035, 10, 8), BLACK_GLASS, { at: [9.71, 1.28, 0.38] });
  for (const sd of [-1, 1]) put(g, torus(0.055, 0.014, 7, 14), BLACK_GLASS, { at: [9.71, 1.14, 0.38 + sd * 0.18], rot: [0, PI / 2, 0] });
  put(g, cyl(0.13, 0.11, 0.15, 16), paint("#b34f38", 0.35), { at: [9.39, 1.08, 0.0] });
  put(g, cyl(0.018, 0.018, 0.3, 8), BLACK_GLASS, { at: [9.39, 1.12, -0.2], rot: [PI / 2.4, 0, 0] }); // saucepan handle
  yield;
  // sink + tap on the south run, dishes
  put(g, rbox(0.95, 0.06, 0.55, 0.02), STEEL, { at: [5.6, 0.95, 6.05] });
  put(g, rbox(0.8, 0.04, 0.42, 0.015), paint("#aeb6bd", 0.35), { at: [5.6, 0.96, 6.05], shadow: false }); // basin
  put(g, cyl(0.05, 0.06, 0.07, 12), CHROME, { at: [5.6, 0.99, 6.34] });
  put(g, cyl(0.026, 0.026, 0.36, 10), CHROME, { at: [5.6, 1.18, 6.34] }); // gooseneck riser
  put(g, torus(0.16, 0.023, 8, 18), CHROME, { at: [5.6, 1.36, 6.18], rot: [0, PI / 2, 0] });
  put(g, cyl(0.03, 0.034, 0.09, 10), CHROME, { at: [5.6, 1.28, 6.02] }); // spray head
  put(g, rbox(0.18, 0.025, 0.05, 0.01), CHROME, { at: [5.74, 1.12, 6.34], rot: [0, 0, -0.15] }); // lever
  put(g, cyl(0.04, 0.04, 0.16, 10), paint("#7fb3b0", 0.55), { at: [5.05, 1.04, 6.3] }); // dish soap
  put(g, rbox(0.14, 0.04, 0.1, 0.015), paint("#f2c14e", 0.95), { at: [6.18, 0.99, 6.28] }); // sponge
  for (const ox of [-0.25, 0.28]) put(g, cyl(0.13, 0.1, 0.035, 16), paint("#ffffff", 0.4), { at: [5.6 + ox, 0.98, 5.95] });
  yield;
  // fridge, microwave, kettle, rice cooker, fruit bowl
  put(g, rbox(0.95, 1.95, 0.8, 0.05), STEEL, { at: [9.45, 0.98, 5.35] }); // french-door fridge
  put(g, rbox(0.025, 1.28, 0.02, 0.005), paint("#9aa2a9", 0.45), { at: [9.45, 1.32, 4.945], shadow: false }); // centre seam
  put(g, rbox(0.9, 0.025, 0.02, 0.005), paint("#9aa2a9", 0.45), { at: [9.45, 0.66, 4.945], shadow: false }); // freezer drawer seam
  for (const sd of [-1, 1]) {
    put(g, cyl(0.02, 0.02, 0.62, 10), CHROME, { at: [9.45 + sd * 0.09, 1.28, 4.9] }); // door handles
    put(g, cyl(0.018, 0.018, 0.07, 8), CHROME, { at: [9.45 + sd * 0.09, 1.56, 4.93], rot: [PI / 2, 0, 0] });
    put(g, cyl(0.018, 0.018, 0.07, 8), CHROME, { at: [9.45 + sd * 0.09, 1.0, 4.93], rot: [PI / 2, 0, 0] });
  }
  put(g, cyl(0.02, 0.02, 0.66, 10), CHROME, { at: [9.45, 0.58, 4.9], rot: [0, 0, PI / 2] }); // drawer handle
  put(g, rbox(0.24, 0.34, 0.03, 0.015), BLACK_GLASS, { at: [9.18, 1.42, 4.94] }); // water dispenser
  put(g, rbox(0.15, 0.06, 0.012, 0.005), DISPLAY, { at: [9.18, 1.54, 4.92], shadow: false });
  put(g, rbox(0.16, 0.03, 0.05, 0.008), RUBBER, { at: [9.18, 1.24, 4.92] }); // drip tray
  put(g, rbox(0.85, 0.09, 0.02, 0.005), RUBBER, { at: [9.45, 0.07, 4.95], shadow: false }); // bottom vent
  for (const [ox, oy, c] of [[-0.25, 1.62, "#e8a0b4"], [0.05, 1.7, "#f2c14e"], [0.28, 1.55, "#a9cbd9"]] as const)
    put(g, rbox(0.16, 0.2, 0.02, 0.005), paint(c, 0.9), { at: [9.45 + ox, oy, 4.93], rot: [0, 0, 0.08], shadow: false });
  solid(9.45, 5.35, 1.1, 0.95);
  // microwave: black glass door, handle, keypad, clock
  put(g, rbox(0.62, 0.38, 0.45, 0.03), STEEL, { at: [7.6, 1.15, 6.08] });
  put(g, rbox(0.42, 0.3, 0.025, 0.01), BLACK_GLASS, { at: [7.48, 1.15, 5.845], shadow: false });
  put(g, cyl(0.016, 0.016, 0.3, 9), CHROME, { at: [7.72, 1.15, 5.82] });
  put(g, rbox(0.13, 0.3, 0.015, 0.005), BLACK_GLASS, { at: [7.83, 1.15, 5.85], shadow: false });
  put(g, rbox(0.1, 0.045, 0.01, 0.004), DISPLAY, { at: [7.83, 1.26, 5.84], shadow: false });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    put(g, sph(0.011, 7, 6), paint("#c9ced4", 0.5), { at: [7.79 + c * 0.04, 1.16 - r * 0.05, 5.84], shadow: false });
  // electric kettle: body, spout, handle, lid, base
  put(g, cyl(0.13, 0.14, 0.035, 16), BLACK_GLASS, { at: [6.75, 0.975, 6.1] });
  put(g, cyl(0.095, 0.125, 0.24, 18), STEEL, { at: [6.75, 1.11, 6.1] });
  put(g, cyl(0.07, 0.085, 0.035, 16), BLACK_GLASS, { at: [6.75, 1.245, 6.1] });
  put(g, sph(0.028, 9, 7), BLACK_GLASS, { at: [6.75, 1.28, 6.1] });
  put(g, cyl(0.028, 0.045, 0.13, 10), STEEL, { at: [6.62, 1.18, 6.1], rot: [0, 0, 0.7] }); // spout
  put(g, torus(0.085, 0.016, 8, 18), BLACK_GLASS, { at: [6.9, 1.13, 6.1], rot: [0, PI / 2, 0] }); // handle
  put(g, sph(0.014, 7, 6), new THREE.MeshStandardMaterial({
    color: "#ff8a7a", emissive: new THREE.Color("#e5533d"), emissiveIntensity: 1.0,
  }), { at: [6.75, 1.0, 5.965], shadow: false });
  // rice cooker: domed lid, handle, control panel
  put(g, cyl(0.19, 0.17, 0.2, 20), ENAMEL, { at: [4.35, 1.06, 6.05] });
  put(g, sph(0.175, 20, 12), ENAMEL, { at: [4.35, 1.15, 6.05] });
  put(g, torus(0.09, 0.016, 8, 18), BLACK_GLASS, { at: [4.35, 1.3, 6.05], rot: [0, PI / 2, 0] });
  put(g, rbox(0.16, 0.09, 0.02, 0.008), BLACK_GLASS, { at: [4.35, 1.05, 5.865], shadow: false });
  put(g, rbox(0.1, 0.04, 0.01, 0.004), DISPLAY, { at: [4.35, 1.07, 5.85], shadow: false });
  // toaster with bread, coffee machine with cup
  put(g, rbox(0.34, 0.2, 0.22, 0.045), STEEL, { at: [7.05, 1.06, 2.2] });
  for (const sd of [-1, 1]) {
    put(g, rbox(0.2, 0.015, 0.045, 0.005), BLACK_GLASS, { at: [7.05, 1.165, 2.2 + sd * 0.055], shadow: false });
    put(g, rbox(0.17, 0.11, 0.035, 0.03), paint("#e8c898", 0.95), { at: [7.05, 1.2, 2.2 + sd * 0.055] });
  }
  put(g, rbox(0.03, 0.05, 0.04, 0.01), BLACK_GLASS, { at: [7.24, 1.1, 2.2] }); // lever
  put(g, rbox(0.3, 0.42, 0.36, 0.04), BLACK_GLASS, { at: [3.75, 1.17, 6.08] }); // coffee machine
  put(g, rbox(0.2, 0.1, 0.02, 0.008), DISPLAY, { at: [3.75, 1.32, 5.89], shadow: false });
  put(g, cyl(0.035, 0.045, 0.09, 12), STEEL, { at: [3.75, 1.12, 5.92] }); // brew head
  put(g, cyl(0.055, 0.045, 0.09, 14), ENAMEL, { at: [3.75, 1.0, 5.92] }); // cup
  put(g, cyl(0.048, 0.048, 0.012, 14), paint("#5a3a26", 0.5), { at: [3.75, 1.04, 5.92], shadow: false }); // coffee
  put(g, cyl(0.2, 0.13, 0.1, 16), paint("#b98d5f", 0.8), { at: [8.55, 1.0, 6.05] });
  for (const [ox, oz, c] of [[-0.08, 0, "#e58a5a"], [0.08, 0.05, "#c94f4f"], [0, -0.09, "#f2c14e"]] as const)
    put(g, sph(0.075, 12, 9), paint(c, 0.7), { at: [8.55 + ox, 1.12, 6.05 + oz] });
  yield;
  // wall cabinets + hanging utensils on the east wall
  put(g, rbox(0.42, 0.85, 3.4, 0.03), paint("#e9dcc4", 0.85), { at: [9.78, 1.95, 1.4] });
  for (let i = 0; i < 4; i++)
    put(g, rbox(0.03, 0.7, 0.72, 0.01), woodMat("#c9a06a"), { at: [9.55, 1.95, 0.15 + i * 0.84] });
  yield;
  // island with stools and pendant lights
  counter(6.1, 2.2, 2.6, 1.0, true);
  put(g, cyl(0.19, 0.13, 0.1, 16), paint("#7fb3b0", 0.7), { at: [5.6, 1.0, 2.2] });
  for (const [ox, c] of [[-0.07, "#c94f4f"], [0.08, "#f2c14e"]] as const)
    put(g, sph(0.07, 12, 9), paint(c, 0.7), { at: [5.6 + ox, 1.1, 2.2] });
  put(g, rbox(0.5, 0.035, 0.36, 0.01), woodMat("#d9b98a"), { at: [6.7, 0.98, 2.25], rot: [0, 0.2, 0] });
  for (const ox of [-0.8, 0, 0.8]) {
    put(g, cyl(0.24, 0.24, 0.08, 16), woodMat("#c9a06a"), { at: [6.1 + ox, 0.68, 3.15] });
    put(g, cyl(0.035, 0.05, 0.64, 9), paint("#8a8f96", 0.45), { at: [6.1 + ox, 0.32, 3.15] });
    solid(6.1 + ox, 3.15, 0.55, 0.55);
    put(g, cyl(0.015, 0.015, 0.75, 6), paint("#3a3f44", 0.6), { at: [6.1 + ox, 2.3, 2.2] });
    put(g, sph(0.21, 16, 12), LAMP, { at: [6.1 + ox, 1.86, 2.2], scale: [1, 0.85, 1], shadow: false });
  }
  yield;
  // dining table + four chairs + vase
  rug(5.2, -0.9, 3.4, 2.5, "#e5d9c3");
  put(g, cyl(0.95, 0.95, 0.07, 26), woodMat("#c9a06a"), { at: [5.2, 0.74, -0.9] });
  put(g, cyl(0.09, 0.13, 0.72, 12), woodMat(TRIM), { at: [5.2, 0.36, -0.9] });
  put(g, cyl(0.09, 0.06, 0.3, 12), paint("#7fb3b0", 0.5), { at: [5.2, 0.93, -0.9] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    put(g, sph(0.075, 10, 8), paint(i % 2 ? "#e8a0b4" : "#f6c9d4", 0.9),
      { at: [5.2 + Math.cos(a) * 0.13, 1.18 + (i % 2) * 0.06, -0.9 + Math.sin(a) * 0.13] });
  }
  for (const [ox, oz] of [[-0.45, 0.35], [0.45, 0.35], [-0.45, -0.35], [0.45, -0.35]] as const)
    put(g, cyl(0.14, 0.11, 0.035, 16), paint("#ffffff", 0.4), { at: [5.2 + ox, 0.8, -0.9 + oz] });
  solid(5.2, -0.9, 2.1, 2.1);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    const x = 5.2 + Math.cos(a) * 1.35, z = -0.9 + Math.sin(a) * 1.35;
    const ch = new THREE.Group(); ch.position.set(x, 0, z); ch.rotation.y = -a - PI / 2; g.add(ch);
    put(ch, rbox(0.46, 0.07, 0.44, 0.03), paint("#e9dcc4", 0.95), { at: [0, 0.46, 0] });
    put(ch, rbox(0.46, 0.55, 0.07, 0.03), woodMat("#c9a06a"), { at: [0, 0.8, -0.2], rot: [-0.08, 0, 0] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      put(ch, cyl(0.025, 0.025, 0.46, 7), woodMat(TRIM), { at: [sx * 0.18, 0.23, sz * 0.17] });
    solid(x, z, 0.6, 0.6);
  }
  sign(g, "廚房", 0.8, [6.4, 2.15, 6.46], PI, "#c9a06a", "#fdf6ec");
  plant(2.9, 5.9, 0.9); plant(9.45, -1.9, 1.0);

  rug(0.8, -0.4, 1.5, 5.6, "#cdd8c2"); // corridor runner, doors stay clear
  /* A tenant's cooking: steam over the pot; then dishes on the table. */
  const steamMat = new THREE.MeshStandardMaterial({
    color: "#ffffff", roughness: 1, transparent: true, opacity: 0.55,
  });
  const cooking = new THREE.Group(); cooking.visible = false; g.add(cooking);
  for (let i = 0; i < 6; i++)
    put(cooking, sph(0.09 + (i % 3) * 0.035, 10, 8), steamMat,
      { at: [9.62 + Math.sin(i * 2.1) * 0.09, 1.42 + i * 0.14, 0.34 + Math.cos(i * 1.7) * 0.08], shadow: false });
  const meal = new THREE.Group(); meal.visible = false; g.add(meal);
  for (const [ox, oz, c] of [[-0.42, 0.1, "#c94f4f"], [0.4, -0.15, "#7fae72"], [0.05, 0.42, "#e8a541"], [-0.1, -0.45, "#f3e2c2"]] as const) {
    put(meal, cyl(0.21, 0.15, 0.09, 16), paint("#fdf6ec", 0.45), { at: [5.2 + ox, 0.82, -0.9 + oz] });
    put(meal, sph(0.16, 13, 9), paint(c, 0.8), { at: [5.2 + ox, 0.88, -0.9 + oz], scale: [1, 0.5, 1], shadow: false });
    put(meal, sph(0.07, 9, 7), steamMat, { at: [5.2 + ox, 1.08, -0.9 + oz], shadow: false });
    put(meal, sph(0.05, 9, 7), steamMat, { at: [5.26 + ox, 1.22, -0.86 + oz], shadow: false });
  }
  put(meal, cyl(0.16, 0.13, 0.14, 14), paint("#b98d5f", 0.8), { at: [5.2, 0.85, -0.9] }); // rice pot
  const people: UpstairsPlace["people"] = [];
  const spots: Record<string, Anchor> = {
    main: anchor("main", -4.6, 0.1, PI),
    entry: anchor("entry", 0.8, 5.2, PI),
  };
  return {
    group: g, size: [24, 17.5], obstacles, spots, people,
    setMeal: (on) => { meal.visible = on; },
    setCooking: (on) => { cooking.visible = on; },
  };
}
