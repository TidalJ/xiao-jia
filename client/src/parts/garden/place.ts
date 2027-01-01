/* 後花園 — behind the house: six raised beds whose plants grow through
   visible stages, a chicken coop with hens wandering and pecking, a
   tool shed, watering can, fence, a big tree and libie playing. The
   main house and its floor plan are untouched; this is its own place. */
import * as THREE from "three";
import { CROPS, cropById, type GardenEvent, type Plot } from "../../garden";
import { buildLibie } from "../characters";
import { cyl, put, rbox, sph, torus, type Anchor } from "../shared/kit";
import {
  bench, bush, fence, ground, lampPost, leafMat, paint, sign, stringLights, tree, woodMat,
} from "../travel/sceneKit";

const PI = Math.PI;
type Rect = [number, number, number, number];
export interface GardenPlace {
  group: THREE.Group; size: [number, number]; obstacles: Rect[];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  /** Show each bed's crop at its growth stage (0 empty .. 5 ready). */
  setPlots(plots: readonly (Plot & { stage: number })[]): void;
  /** Hens in the yard (0 hides them). */
  setChickens(count: number): void;
  /** Eggs waiting in the nest right now (what you see is what you pick). */
  setEggs(count: number): void;
  /** Picking / egg-collecting / hen interaction being acted out. */
  setEvent(event: GardenEvent | null): void;
  /** Where a hen is now, in place axes (null = not in the yard). */
  henAt(index: number): [number, number, number] | null;
  tick(t: number, visitors?: readonly (readonly [number, number])[]): void;
  pokes: (() => void)[];
}
const anchor = (name: string, x: number, z: number, facing: number): Anchor =>
  ({ name, at: [x, 0, z], facing, pose: "stand", approach: [x, z] });

export const PLOT_AT: [number, number][] = [
  [-5.6, -3.2], [-2.5, -3.2], [0.6, -3.2],
  [-5.6, -0.5], [-2.5, -0.5], [0.6, -0.5],
];

function plantMesh(cropId: string, stage: number): THREE.Group {
  const g = new THREE.Group();
  const crop = cropById(cropId) ?? CROPS[0]!;
  if (stage <= 1) {
    // just sown: little sprouts already poking out, two seed leaves each
    for (let i = 0; i < 6; i++) {
      const x = -0.85 + (i % 3) * 0.85, z = -0.28 + Math.floor(i / 3) * 0.56;
      put(g, sph(0.09, 9, 7), paint("#6e4a2b", 0.98), { at: [x, 0.38, z], scale: [1.2, 0.45, 1.2], shadow: false });
      put(g, cyl(0.012, 0.018, 0.16, 6), leafMat("#7ab87f"), { at: [x, 0.46, z] });
      for (const sd of [-1, 1])
        put(g, sph(0.07, 9, 7), leafMat(crop.leaf), { at: [x + sd * 0.07, 0.56, z], scale: [1.25, 0.45, 0.8], rot: [0, sd * 0.4, sd * -0.5], shadow: false });
      put(g, sph(0.035, 8, 6), leafMat("#a8d8a0"), { at: [x, 0.58, z], shadow: false });
    }
    return g;
  }
  const h = [0, 0, 0.22, 0.48, 0.72, 0.82][stage]!;
  const spread = [0, 0, 0.16, 0.3, 0.42, 0.46][stage]!;
  for (let i = 0; i < 6; i++) {
    const x = -0.85 + (i % 3) * 0.85, z = -0.28 + Math.floor(i / 3) * 0.56;
    put(g, cyl(0.02, 0.03, h, 7), leafMat("#4b7a44"), { at: [x, 0.36 + h / 2, z] });
    if (cropId === "carrot") { // feathery tops, orange shoulder peeking out
      for (let j = 0; j < 5; j++)
        put(g, cyl(0.008, 0.016, h * 1.15, 5), leafMat(crop.leaf),
          { at: [x + Math.cos(j * 1.26) * 0.09, 0.4 + h * 0.55, z + Math.sin(j * 1.26) * 0.09], rot: [Math.sin(j * 1.26) * 0.45, 0, Math.cos(j * 1.26) * -0.45] });
      if (stage >= 3) put(g, sph(0.075, 9, 7), paint(crop.fruit, 0.8), { at: [x, 0.4, z], scale: [1, 0.6, 1] });
    } else if (cropId === "greens" || cropId === "strawberry") { // leafy rosette
      for (let j = 0; j < 6; j++) {
        const a = j * 1.05 + i;
        put(g, sph(spread * 0.62, 10, 7), leafMat(crop.leaf),
          { at: [x + Math.cos(a) * spread * 0.55, 0.42 + h * 0.5, z + Math.sin(a) * spread * 0.55], scale: [1.3, 0.4, 0.85], rot: [0, -a, 0.35] });
      }
      put(g, sph(spread * 0.55, 10, 8), leafMat("#a8d8a0"), { at: [x, 0.46 + h * 0.62, z], scale: [1, 0.75, 1] });
    } else {
      put(g, sph(spread, 12, 9), leafMat(crop.leaf), { at: [x, 0.4 + h, z], scale: [1.15, 0.8, 1] });
      for (let j = 0; j < 4; j++) {
        const a = j * 1.57 + i * 0.7;
        put(g, sph(spread * 0.5, 9, 7), leafMat(crop.leaf),
          { at: [x + Math.cos(a) * spread * 0.8, 0.36 + h * 0.75, z + Math.sin(a) * spread * 0.8], scale: [1.2, 0.45, 0.8], rot: [0, -a, 0.3], shadow: false });
      }
    }
    if (stage >= 4) {
      const n = stage === 5 ? 4 : 2;
      for (let j = 0; j < n; j++) {
        const a = j * 1.7 + i;
        put(g, sph(crop.kind === "flower" ? 0.11 : 0.095, 10, 8), paint(crop.fruit, 0.7),
          { at: [x + Math.cos(a) * spread * 0.85, 0.42 + h + (j % 2) * 0.12, z + Math.sin(a) * spread * 0.7], shadow: false });
      }
    }
  }
  return g;
}

function chickenMesh(i: number): THREE.Group {
  const g = new THREE.Group();
  const chick = i >= 3; // the little ones trail after the hens
  if (chick) g.scale.setScalar(0.55);
  const body = paint(chick ? "#f7d774" : i % 3 === 0 ? "#c98a6a" : i % 3 === 1 ? "#fdf6ec" : "#e8cf8a", 0.95);
  put(g, sph(0.21, 14, 11), body, { at: [0, 0.3, 0], scale: [1.15, 0.95, 0.9] });
  put(g, sph(0.13, 12, 10), body, { at: [0.2, 0.48, 0] });
  put(g, cyl(0.005, 0.045, 0.13, 8), paint("#e8a541", 0.7), { at: [0.35, 0.46, 0], rot: [0, 0, -PI / 2] });
  for (let j = 0; j < 3; j++)
    put(g, sph(0.045, 8, 7), paint("#c94f4f", 0.8), { at: [0.16 + j * 0.05, 0.62, 0], shadow: false });
  put(g, sph(0.05, 8, 7), paint("#c94f4f", 0.8), { at: [0.28, 0.38, 0], scale: [1, 1.3, 0.7], shadow: false });
  for (const sd of [-1, 1]) {
    put(g, sph(0.028, 8, 6), paint("#2e2c34", 0.6), { at: [0.29, 0.52, sd * 0.09], shadow: false });
    const wing = put(g, sph(0.15, 11, 8), body, { at: [-0.02, 0.34, sd * 0.18], scale: [1.2, 0.75, 0.4] });
    (g.userData.wings as THREE.Mesh[] | undefined)?.push(wing) ?? (g.userData.wings = [wing]);
    put(g, cyl(0.014, 0.014, 0.2, 6), paint("#e8a541", 0.8), { at: [0.03, 0.1, sd * 0.08] });
    for (let t = 0; t < 3; t++)
      put(g, cyl(0.008, 0.008, 0.09, 5), paint("#e8a541", 0.8),
        { at: [0.07, 0.015, sd * 0.08 + (t - 1) * 0.035], rot: [0, (t - 1) * 0.5, PI / 2] });
  }
  for (let j = 0; j < 3; j++)
    put(g, rbox(0.2, 0.05, 0.07, 0.02), body, { at: [-0.26, 0.46 + j * 0.05, (j - 1) * 0.06], rot: [0, (j - 1) * 0.35, 0.75] });
  g.userData.phase = i * 1.93;
  return g;
}

/** In short steps, so that the picture goes on meanwhile. */
export function* buildGarden(): Generator<void, GardenPlace> {
  const g = new THREE.Group(); g.name = "garden";
  const obstacles: Rect[] = [];
  const solid = (x: number, z: number, w: number, d: number) => { obstacles.push([x, z, w, d]); };
  ground(g, 19, 13.5, "grass"); yield;
  ground(g, 3.2, 12.5, "stone", [2.9, 0.012, 0]); yield; // garden path
  sign(g, "小團小鼠後花園", 2.6, [2.9, 1.7, 6.1], 0, "#41603b", "#fdf6ec"); yield;
  for (const sd of [-1, 1])
    { put(g, cyl(0.045, 0.055, 1.7, 8), woodMat("#7a5a3a"), { at: [2.9 + sd * 1.15, 0.85, 6.16] }); yield; }
  // raised beds
  const bedGroups: THREE.Group[] = [];
  PLOT_AT.forEach(([x, z], i) => {
    const bed = new THREE.Group(); bed.position.set(x, 0, z); g.add(bed);
    put(bed, rbox(2.6, 0.36, 1.25, 0.04), woodMat("#8a5a3c"), { at: [0, 0.18, 0] });
    for (const sd of [-1, 1]) {
      put(bed, rbox(2.66, 0.09, 0.1, 0.02), woodMat("#a97f4e"), { at: [0, 0.38, sd * 0.6] });
      put(bed, rbox(0.1, 0.09, 1.3, 0.02), woodMat("#a97f4e"), { at: [sd * 1.3, 0.38, 0] });
    }
    put(bed, rbox(2.44, 0.14, 1.08, 0.03), paint("#6e4a2b", 0.98), { at: [0, 0.36, 0] });
    sign(bed, `菜畦${i + 1}`, 0.85, [0, 0.72, 0.72], 0, "#fff8ec", "#41603b");
    put(bed, cyl(0.025, 0.03, 0.72, 7), woodMat("#7a5a3a"), { at: [0, 0.36, 0.75] });
    const plants = new THREE.Group(); plants.name = "plants"; bed.add(plants);
    bedGroups.push(plants);
    solid(x, z, 2.85, 1.5);
  }); yield;
  // flower border along the path
  for (let i = 0; i < 9; i++) { bush(g, 1.55, -5.4 + i * 1.35, 0.62, ["#e8a0a8", "#f3d48a", "#c9a0d9"][i % 3]); yield; }
  // tool shed + watering can + tools
  const shed = new THREE.Group(); shed.position.set(-7.9, 0, -5.3); shed.rotation.y = 0.3; g.add(shed); yield;
  put(shed, rbox(2.3, 1.8, 1.7, 0.04), woodMat("#9a6c44"), { at: [0, 0.9, 0] }); yield;
  for (const sd of [-1, 1])
    { put(shed, rbox(1.5, 0.08, 2.05, 0.03), paint("#5f4a38", 0.9), { at: [sd * 0.58, 2.12, 0], rot: [0, 0, -sd * 0.55] }); yield; }
  put(shed, rbox(0.8, 1.35, 0.06, 0.02), woodMat("#6e4a2b"), { at: [-0.35, 0.68, 0.87] }); yield;
  put(shed, rbox(0.62, 0.62, 0.05, 0.02), paint("#ffe9a8", 0.35), { at: [0.58, 1.15, 0.87] }); yield;
  sign(shed, "工具房", 1.0, [0, 1.72, 0.9], 0, "#5f452c", "#f6ead6"); yield;
  solid(-7.9, -5.3, 2.7, 2.1);
  const can = new THREE.Group(); can.position.set(-6.2, 0, -4.2); can.rotation.y = 0.7; g.add(can); yield;
  put(can, cyl(0.17, 0.2, 0.34, 14), paint("#7fb3b0", 0.5), { at: [0, 0.17, 0] }); yield;
  put(can, cyl(0.02, 0.045, 0.42, 9), paint("#7fb3b0", 0.5), { at: [0.26, 0.22, 0], rot: [0, 0, -1.05] }); yield;
  put(can, sph(0.07, 10, 8), paint("#5f8a8a", 0.5), { at: [0.44, 0.32, 0], scale: [1, 0.6, 1] }); yield;
  put(can, torus(0.15, 0.022, 7, 18, PI), paint("#5f8a8a", 0.5), { at: [-0.05, 0.36, 0], rot: [0, PI / 2, 0] }); yield;
  for (const [x, z, ry] of [[-6.75, -4.5, 0.4], [-6.5, -4.65, 0.15]] as const) {
    put(g, cyl(0.02, 0.025, 0.95, 7), woodMat("#a97f4e"), { at: [x, 0.48, z], rot: [0.32, 0, ry] });
    put(g, rbox(0.16, 0.26, 0.03, 0.01), paint("#8a8f96", 0.4), { at: [x + Math.sin(ry) * 0.42, 0.06, z + 0.16], rot: [0.5, ry, 0] });
    yield;
  }
  // chicken coop + run
  const coop = new THREE.Group(); coop.position.set(6.6, 0, -4.1); coop.rotation.y = -0.25; g.add(coop); yield;
  put(coop, rbox(2.5, 1.25, 1.8, 0.04), woodMat("#b98a5a"), { at: [0, 0.85, 0] }); yield;
  for (const sd of [-1, 1])
    { put(coop, rbox(1.6, 0.08, 2.15, 0.03), paint("#b34f38", 0.85), { at: [sd * 0.62, 1.78, 0], rot: [0, 0, -sd * 0.52] }); yield; }
  put(coop, rbox(0.62, 0.72, 0.06, 0.02), woodMat("#6e4a2b"), { at: [-0.55, 0.72, 0.92] }); yield;
  put(coop, rbox(0.72, 0.5, 0.05, 0.02), paint("#ffe9a8", 0.4), { at: [0.62, 1.05, 0.92] }); yield;
  for (const sd of [-1, 1]) { for (const fz of [-1, 1])
    put(coop, cyl(0.05, 0.06, 0.5, 8), woodMat("#7a5a3a"), { at: [sd * 1.05, 0.25, fz * 0.7] }); yield; }
  const ramp = put(coop, rbox(0.55, 0.05, 1.25, 0.02), woodMat("#c9a06a"), { at: [-0.55, 0.28, 1.45], rot: [0.5, 0, 0] }); yield;
  void ramp;
  // plank siding, shingled roof, framed window, perch, nest boxes, run
  for (let i = 0; i < 9; i++)
    put(coop, rbox(0.24, 1.2, 0.03, 0.01), woodMat(i % 2 ? "#c49a68" : "#b98a5a"), { at: [-1.08 + i * 0.27, 0.85, 0.915] });
  for (const sd of [-1, 1]) for (let r = 0; r < 4; r++)
    put(coop, rbox(1.62, 0.045, 2.2, 0.015), paint(r % 2 ? "#a8442f" : "#b34f38", 0.9),
      { at: [sd * (0.2 + r * 0.3), 2.02 - r * 0.17, 0], rot: [0, 0, -sd * 0.52] });
  put(coop, cyl(0.055, 0.055, 2.25, 9), woodMat("#6e4a2b"), { at: [0, 2.12, 0], rot: [PI / 2, 0, 0] });
  put(coop, rbox(0.84, 0.62, 0.04, 0.015), woodMat("#fdf6ec"), { at: [0.62, 1.05, 0.93] });
  put(coop, rbox(0.05, 0.5, 0.03, 0.01), woodMat("#fdf6ec"), { at: [0.62, 1.05, 0.955] });
  put(coop, rbox(0.72, 0.05, 0.03, 0.01), woodMat("#fdf6ec"), { at: [0.62, 1.05, 0.955] });
  for (let i = 0; i < 3; i++)
    put(coop, rbox(0.17, 0.68, 0.03, 0.01), woodMat("#7a5230"), { at: [-0.74 + i * 0.19, 0.72, 0.955] });
  put(coop, sph(0.035, 9, 7), paint("#d8a541", 0.35), { at: [-0.32, 0.72, 0.99] });
  put(coop, cyl(0.03, 0.03, 1.7, 8), woodMat("#8a5a3c"), { at: [0.1, 0.42, 1.55], rot: [0, 0, PI / 2] }); // perch
  for (const sd of [-1, 1]) put(coop, cyl(0.025, 0.03, 0.42, 7), woodMat("#7a5a3a"), { at: [0.1 + sd * 0.75, 0.21, 1.55] });
  for (let i = 0; i < 2; i++) { // nest boxes with straw + eggs on the side
    const nb = new THREE.Group(); nb.position.set(1.42, 0.62, -0.45 + i * 0.9); coop.add(nb);
    put(nb, rbox(0.42, 0.4, 0.72, 0.03), woodMat("#a97f4e"), {});
    put(nb, rbox(0.5, 0.06, 0.8, 0.02), paint("#b34f38", 0.85), { at: [0.04, 0.26, 0], rot: [0, 0, -0.3] });
    put(nb, cyl(0.24, 0.19, 0.12, 12), paint("#e8cf8a", 0.98), { at: [0.05, 0.2, 0] });
    put(nb, sph(0.055, 10, 8), paint("#fdf6ec", 0.6), { at: [0.02, 0.28, -0.1], scale: [1, 1.25, 1] });
    put(nb, sph(0.055, 10, 8), paint("#f3e2c2", 0.6), { at: [0.1, 0.28, 0.12], scale: [1, 1.25, 1] });
  }
  put(coop, cyl(1.55, 1.65, 0.05, 20), paint("#e8cf8a", 0.98), { at: [0, 0.025, 2.3] }); // straw run
  for (let i = 0; i < 10; i++) { // run fence posts + rails
    const a = (i / 10) * PI * 2;
    put(coop, cyl(0.028, 0.033, 0.62, 7), woodMat("#8a5a3c"), { at: [Math.cos(a) * 1.85, 0.31, 2.3 + Math.sin(a) * 1.35] });
  }
  sign(coop, "雞舍", 0.95, [0, 1.62, 0.95], 0, "#b34f38", "#fdf6ec");
  solid(6.6, -4.1, 2.9, 2.2);
  // nest box with eggs, feed trough, water bowl
  const nest = new THREE.Group(); nest.position.set(5.1, 0, -2.2); g.add(nest); yield;
  put(nest, rbox(0.95, 0.42, 0.75, 0.04), woodMat("#a97f4e"), { at: [0, 0.21, 0] }); yield;
  put(nest, cyl(0.34, 0.28, 0.16, 14), paint("#e8cf8a", 0.98), { at: [0, 0.46, 0] }); yield;
  const eggGroup = new THREE.Group(); eggGroup.name = "eggs"; nest.add(eggGroup); yield;
  sign(nest, "雞窩撿蛋", 1.0, [0, 0.95, 0.42], 0, "#fff8ec", "#8a4a3a"); yield;
  solid(5.1, -2.2, 1.15, 0.95);
  put(g, rbox(1.25, 0.18, 0.4, 0.04), woodMat("#8a5a3c"), { at: [7.6, 0.12, -1.7] }); yield;
  put(g, rbox(1.1, 0.08, 0.28, 0.02), paint("#e8cf8a", 0.95), { at: [7.6, 0.24, -1.7] }); yield;
  put(g, cyl(0.3, 0.22, 0.16, 14), paint("#7fb3b0", 0.5), { at: [6.6, 0.08, -1.5] }); yield;
  put(g, cyl(0.26, 0.26, 0.04, 14), paint("#a8d8e2", 0.25), { at: [6.6, 0.15, -1.5], shadow: false }); yield;
  // harvest basket + stall table for selling
  const basket = new THREE.Group(); basket.position.set(2.9, 0, 2.6); g.add(basket); yield;
  put(basket, cyl(0.34, 0.26, 0.42, 14, true), woodMat("#b98a5a"), { at: [0, 0.21, 0] }); yield;
  put(basket, torus(0.3, 0.028, 7, 20, PI), woodMat("#8a5a3c"), { at: [0, 0.42, 0] }); yield;
  put(basket, sph(0.13, 11, 8), paint("#c94f4f", 0.7), { at: [-0.12, 0.44, 0.05] }); yield;
  put(basket, sph(0.12, 11, 8), paint("#7ab87f", 0.8), { at: [0.13, 0.45, -0.04] }); yield;
  put(basket, sph(0.11, 11, 8), paint("#f2c14e", 0.8), { at: [0.02, 0.5, 0.14] }); yield;
  const stallTable = new THREE.Group(); stallTable.position.set(6.3, 0, 3.4); stallTable.rotation.y = -0.35; g.add(stallTable); yield;
  put(stallTable, rbox(2.3, 0.72, 0.85, 0.03), woodMat("#8a5a3c"), { at: [0, 0.36, 0] }); yield;
  put(stallTable, rbox(2.44, 0.07, 0.98, 0.02), woodMat("#c9a06a"), { at: [0, 0.76, 0] }); yield;
  for (const sd of [-1, 1]) {
    put(stallTable, cyl(0.035, 0.035, 1.8, 8), woodMat("#7a5a3a"), { at: [sd * 1.12, 0.9, 0.42] });
    put(stallTable, cyl(0.035, 0.035, 1.6, 8), woodMat("#7a5a3a"), { at: [sd * 1.12, 0.8, -0.42] });
    yield;
  }
  for (let i = 0; i < 6; i++)
    { put(stallTable, rbox(0.44, 0.045, 1.25, 0.015), paint(i % 2 ? "#fdf6ec" : "#7a9a5a", 0.9),
      { at: [-1.1 + i * 0.44, 1.86, 0.02], rot: [0.24, 0, 0] }); yield; }
  sign(stallTable, "自家種的 · 新鮮賣", 1.9, [0, 1.48, 0.5], 0, "#fff8ec", "#41603b"); yield;
  solid(6.3, 3.4, 2.7, 1.5);
  // fence, tree, bench, lamps
  fence(g, -2.5, -6.45, 13.5, 0); fence(g, -9.15, 0, 13, PI / 2); fence(g, 9.15, 0, 13, PI / 2); yield;
  fence(g, -5.9, 6.45, 6.4, 0); fence(g, 6.6, 6.45, 5.2, 0); yield;
  tree(g, -8.2, 3.6, 1.3); tree(g, 8.5, 0.9, 1.0, "#72906e"); yield;
  bench(g, -3.4, 3.1, 0.4); yield;
  solid(-3.4, 3.1, 1.9, 0.8);
  lampPost(g, 1.6, 5.9); lampPost(g, -7.6, 0.9); yield;
  stringLights(g, [-8.2, 2.6, 3.6], [2.9, 2.1, 6.1], 9); yield;
  bush(g, -8.6, -2.4, 0.95, "#e8a0a8"); bush(g, 4.6, 5.8, 0.9, "#f3d48a"); yield;
  // hens + libie playing
  const hens: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const hen = chickenMesh(i);
    hen.visible = false;
    g.add(hen);
    hens.push(hen);
    yield;
  }
  const libie = buildLibie({ lite: true }); yield;
  libie.root.position.set(-1.2, 0, 4.6); yield;
  g.add(libie.root); yield;
  let plotKey = "";
  let henCount = 0;
  const setPlots = (plots: readonly (Plot & { stage: number })[]) => {
    const key = plots.map((p) => `${p.crop ?? "-"}${p.stage}`).join("|");
    if (key === plotKey) return;
    plotKey = key;
    bedGroups.forEach((plants, i) => {
      plants.clear();
      plants.scale.set(1, 1, 1);
      const p = plots[i];
      if (p?.crop && p.stage > 0) plants.add(plantMesh(p.crop, p.stage));
    });
  };
  /* Eggs in the nest: exactly as many as can be collected. */
  let eggTotal = 0;
  let eggsShown = -1;
  const renderEggs = (n: number) => {
    if (n === eggsShown) return;
    eggsShown = n;
    eggGroup.clear();
    for (let i = 0; i < Math.min(12, n); i++)
      put(eggGroup, sph(0.075, 11, 9), paint(i % 2 ? "#f3e2c2" : "#fdf6ec", 0.6),
        { at: [-0.24 + (i % 4) * 0.16, 0.55 + Math.floor(i / 8) * 0.09, -0.14 + (Math.floor(i / 4) % 2) * 0.2], scale: [0.85, 1.1, 0.85], shadow: false });
  };
  const setEggs = (count: number) => { eggTotal = Math.max(0, count); };
  const setChickens = (count: number) => {
    henCount = Math.min(6, count);
    hens.forEach((hen, i) => { hen.visible = i < henCount; });
  };
  /* The picking basket: carried to the bed or the nest, filling up
     one piece at a time while somebody crouches there picking. */
  const pickBasket = new THREE.Group();
  pickBasket.visible = false;
  g.add(pickBasket);
  put(pickBasket, cyl(0.3, 0.23, 0.38, 14, true), woodMat("#b98a5a"), { at: [0, 0.19, 0] });
  put(pickBasket, torus(0.27, 0.026, 7, 20, PI), woodMat("#8a5a3c"), { at: [0, 0.38, 0] });
  const pickFruit: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const f = put(pickBasket, sph(0.095, 11, 8), new THREE.MeshStandardMaterial({ color: "#c94f4f", roughness: 0.65 }),
      { at: [-0.14 + (i % 3) * 0.14, 0.4 + Math.floor(i / 6) * 0.1, -0.1 + (Math.floor(i / 3) % 2) * 0.16], shadow: false });
    f.visible = false;
    pickFruit.push(f);
  }
  /* Feed grains scattered for the hens. */
  const grains = new THREE.Group();
  grains.position.set(6.15, 0.02, -0.15);
  grains.visible = false;
  g.add(grains);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.08 + (i % 7) * 0.07;
    put(grains, sph(0.028, 7, 6), paint(i % 2 ? "#f2c14e" : "#e8a541", 0.8),
      { at: [Math.cos(a) * r, 0, Math.sin(a) * r * 0.8], scale: [1, 0.55, 1], shadow: false });
  }
  let event: GardenEvent | null = null;
  let eventKey = "";
  let pickT = 0;
  const setEvent = (ev: GardenEvent | null) => {
    const key = ev ? `${ev.kind}:${ev.index}:${ev.at}` : "";
    if (key !== eventKey) { eventKey = key; pickT = 0; }
    event = ev;
  };
  const henPos = hens.map((_, i) => new THREE.Vector2(6.7 + Math.sin(i * 1.93) * 1.4, -0.4 + Math.cos(i * 1.7) * 1.2));
  const henAt = (index: number): [number, number, number] | null =>
    index < henCount ? [henPos[index]!.x, 0.36, henPos[index]!.y] : null;
  let lastT = 0;
  const tick = (t: number, visitors: readonly (readonly [number, number])[] = []) => {
    const dt = Math.min(0.05, Math.max(0, t - lastT || 0.016));
    lastT = t;
    const ev = event && Date.now() - event.at < 45000 ? event : null;
    grains.visible = ev?.kind === "henFeed";
    /* basket + picking progress, only while somebody is at the bed/nest */
    if (ev?.kind === "harvest" || ev?.kind === "eggs") {
      const at: [number, number] = ev.kind === "harvest" ? PLOT_AT[ev.index]! : [5.1, -2.2];
      pickBasket.visible = true;
      pickBasket.position.set(at[0] + 0.62, 0, at[1] + 1.02);
      const near = visitors.some(([x, z]) => Math.hypot(x - at[0], z - (at[1] + 1)) < 1.9);
      if (near) pickT += dt;
      const picked = Math.min(8, Math.floor(pickT / 1.05));
      pickFruit.forEach((f, i) => {
        f.visible = i < picked;
        (f.material as THREE.MeshStandardMaterial).color.set(ev.kind === "eggs" ? "#fdf6ec" : ev.color ?? "#c94f4f");
        f.scale.setScalar(ev.kind === "eggs" ? 0.8 : 1);
      });
      if (ev.kind === "eggs") renderEggs(Math.max(0, eggTotal - picked));
      if (ev.kind === "harvest") {
        const plants = bedGroups[ev.index];
        if (plants) plants.scale.y = 1 - 0.45 * Math.max(0, Math.min(1, (picked - 3) / 4));
      }
    } else {
      pickBasket.visible = false;
      renderEggs(eggTotal);
      bedGroups.forEach((plants) => { plants.scale.y = 1; });
    }
    /* hens wander and peck; chicks trail their mother; an interaction
       gathers them, flaps wings and hops — libie keeps her distance */
    hens.forEach((hen, i) => {
      if (!hen.visible) return;
      const ph = hen.userData.phase as number;
      const pos = henPos[i]!;
      let tx = 6.7 + Math.sin(t * 0.14 + ph) * 1.9;
      let tz = -0.4 + Math.cos(t * 0.11 + ph * 1.7) * 1.7;
      let peck = Math.sin(t * 2.2 + ph) > 0.86;
      let flap = 0;
      if (i >= 3 && i - 3 < henCount) { // chick following its mother
        const mum = henPos[i - 3]!;
        tx = mum.x - 0.42 + Math.sin(t * 0.9 + ph) * 0.16;
        tz = mum.y + 0.3 + Math.cos(t * 0.8 + ph) * 0.14;
      }
      if (ev?.kind === "henFeed") {
        tx = 6.15 + Math.cos(ph * 3) * (0.42 + (i % 3) * 0.16);
        tz = -0.15 + Math.sin(ph * 3) * (0.36 + (i % 2) * 0.16);
        peck = Math.sin(t * 6 + ph * 4) > 0.1;
      } else if (ev?.kind === "henPet" && i === ev.index) {
        tx = 6.32; tz = -0.35;
        flap = Math.max(0, Math.sin(t * 7)) * (Math.hypot(pos.x - tx, pos.y - tz) < 0.5 ? 1 : 0.3);
        peck = false;
      } else if (ev?.kind === "henPet") {
        tx = 6.5 + Math.cos(ph * 2.5) * 0.75;
        tz = 0.25 + Math.sin(ph * 2.5) * 0.55;
      } else if (ev?.kind === "henHome") {
        tx = 5.95 + (i % 3) * 0.42;
        tz = -2.45 - Math.floor(i / 3) * 0.4;
        flap = Math.max(0, Math.sin(t * 5 + ph * 3)) * 0.5;
        peck = Math.sin(t * 3 + ph) > 0.7;
      } else if (ev?.kind === "eggs") {
        flap = Math.max(0, Math.sin(t * 6 + ph * 2)) * 0.45;
      }
      const dx = tx - pos.x, dz = tz - pos.y;
      const dist = Math.hypot(dx, dz);
      const step = Math.min(dist, dt * (ev ? 1.5 : 0.55));
      if (dist > 0.01) { pos.x += (dx / dist) * step; pos.y += (dz / dist) * step; }
      const moving = dist > 0.08;
      hen.position.set(pos.x, (moving ? Math.abs(Math.sin(t * 7 + ph)) * 0.025 : 0) + flap * 0.05, pos.y);
      if (moving) hen.rotation.y = Math.atan2(dx, dz) - PI / 2;
      else if (ev?.kind === "henFeed") hen.rotation.y = Math.atan2(6.15 - pos.x, -0.15 - pos.y) - PI / 2;
      else if (ev?.kind === "henPet" && i === ev.index) hen.rotation.y = Math.atan2(5.75 - pos.x, -0.35 - pos.y) - PI / 2;
      hen.rotation.z = peck && !moving ? 0.42 + Math.sin(t * 9 + ph) * 0.14 : 0;
      const wings = (hen.userData.wings as THREE.Mesh[] | undefined) ?? [];
      wings.forEach((w, wi) => { w.rotation.x = (wi === 0 ? -1 : 1) * flap * 0.85; });
    });
    // libie pounces around the flower border, well away from the hens;
    // while they are being fed or petted she sits and watches
    if (ev?.kind === "henFeed" || ev?.kind === "henPet" || ev?.kind === "henHome") {
      libie.root.position.lerp(new THREE.Vector3(-0.6, 0, 4.9), Math.min(1, dt * 2));
      libie.root.rotation.y = Math.atan2(6.4 - libie.root.position.x, -0.3 - libie.root.position.z);
      libie.update(dt, 0, libie.root.rotation.y);
    } else {
      const lx = -1.2 + Math.sin(t * 0.22) * 2.0;
      const lz = 4.6 + Math.cos(t * 0.17) * 1.1;
      const dx = lx - libie.root.position.x, dz = lz - libie.root.position.z;
      libie.root.position.set(lx, Math.abs(Math.sin(t * 3.2)) * 0.05, lz);
      if (Math.abs(dx) + Math.abs(dz) > 0.0004) libie.root.rotation.y = Math.atan2(dx, dz);
      libie.update(1 / 60, 0.5, libie.root.rotation.y);
    }
  };
  const pokes = [
    () => setPlots(PLOT_AT.map((_, i) => ({ crop: CROPS[i % CROPS.length]!.id, plantedAt: 0, wateredAt: 0, fertilized: false, stage: 5 }))),
    () => setPlots(PLOT_AT.map(() => ({ crop: null, plantedAt: 0, wateredAt: 0, fertilized: false, stage: 0 }))),
    () => setChickens(6),
    () => setChickens(0),
  ];
  return {
    group: g, size: [19, 13.5], obstacles, spots: {},
    people: [{ kind: "shopper", at: anchor("customer", 6.3, 5.1, PI), does: "talk" }],
    setPlots, setChickens, setEggs, setEvent, henAt, tick, pokes,
  };
}
