/* The six travel destinations beyond the beach — 山裡 / 溫泉 / 古鎮 /
   城市 / 農場 / 島嶼 — each its own little scene: landmark, activity
   props, a stall, seating, a photo arch and people to meet. Common
   layout so the activity spots line up: photo arch centre, landmark
   north-west, activity props north, stall east, bench west. */
import * as THREE from "three";
import { cyl, put, rbox, sph, torus, type Anchor } from "../shared/kit";
import {
  bench, bush, fence, ground, lampPost, leafMat, paint, palm, photoArch,
  pine, rock, sign, stall, stringLights, tree, woodMat,
} from "./sceneKit";

const PI = Math.PI;
type Rect = [number, number, number, number];
export interface DestinationPlace {
  group: THREE.Group; size: [number, number]; obstacles: Rect[];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
}

const anchor = (name: string, x: number, z: number, facing: number): Anchor =>
  ({ name, at: [x, 0, z], facing, pose: "stand", approach: [x, z] });

function base(
  name: string, groundKind: "grass" | "stone" | "pavement" | "sand",
  archColor: string, archText: string, stallAwning: string, stallText: string, goods: string[],
): { place: DestinationPlace; g: THREE.Group; solid: (x: number, z: number, w: number, d: number) => void } {
  const g = new THREE.Group(); g.name = name;
  const obstacles: Rect[] = [];
  const solid = (x: number, z: number, w: number, d: number) => { obstacles.push([x, z, w, d]); };
  ground(g, 19, 13.5, groundKind);
  photoArch(g, 0, 0.9, 0, archColor, archText);
  stall(g, 6.1, 1.4, -0.5, stallAwning, stallText, goods);
  solid(6.1, 1.4, 2.7, 1.6);
  bench(g, -4.7, 2.7, 0.5);
  solid(-4.7, 2.7, 1.9, 0.8);
  lampPost(g, -2.6, 4.6); lampPost(g, 3.4, 4.8);
  sign(g, archText, 1.7, [2.2, 1.35, 5.6], 0.3, "#fff8ec", "#8a4a3a");
  put(g, cyl(0.04, 0.05, 1.35, 8), woodMat("#7a5a3a"), { at: [2.2, 0.68, 5.66] });
  const people = [
    { kind: "cashier", at: anchor("keeper", 6.35, 0.35, PI + 0.5), does: "talk" },
    { kind: "shopper", at: anchor("visitor1", -2.4, 3.6, -0.6), does: "phone" },
    { kind: "shopper", at: anchor("visitor2", 3.9, 3.9, 2.6), does: "talk" },
  ];
  return { place: { group: g, size: [19, 13.5], obstacles, spots: {}, people }, g, solid };
}

function mountain(): DestinationPlace { const g = mountainSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in short steps; the value of the last `next()` is the place. */
export function* mountainSteps(): Generator<void, DestinationPlace> {
  const { place, g, solid } = base("mountain", "grass", "#e8a0a8", "山裡露營地",
    "#7a9a5a", "山裡小吃", ["#c8694a", "#a98f66", "#7a9a5a", "#e8e2d2"]); yield;
  // backdrop peaks
  for (const [x, h, c] of [[-7.5, 4.6, "#7d94a8"], [-2.5, 5.6, "#5f7d94"], [3, 4.9, "#7290a4"], [7.8, 4.2, "#87a3b5"]] as const) {
    put(g, cyl(0.1, 3.1, h, 7), paint(c, 0.95), { at: [x, h / 2 - 0.1, -7.6] });
    put(g, cyl(0.08, 0.85, h * 0.3, 7), paint("#fdf6ec", 0.9), { at: [x, h - h * 0.15 - 0.1, -7.6] });
    yield;
  }
  // wooden cabin landmark
  const cabin = new THREE.Group(); cabin.position.set(-5.7, 0, -3.6); cabin.rotation.y = 0.35; g.add(cabin); yield;
  put(cabin, rbox(3.1, 1.85, 2.5, 0.04), woodMat("#9a6c44"), { at: [0, 0.93, 0] }); yield;
  for (let i = 0; i < 5; i++)
    { put(cabin, rbox(3.16, 0.07, 2.56, 0.02), woodMat("#7a5a3a"), { at: [0, 0.35 + i * 0.36, 0] }); yield; }
  for (const sd of [-1, 1])
    { put(cabin, rbox(2.05, 0.09, 2.95, 0.03), paint("#5f4a38", 0.9), { at: [sd * 0.82, 2.28, 0], rot: [0, 0, -sd * 0.58] }); yield; }
  put(cabin, rbox(0.72, 1.3, 0.07, 0.02), woodMat("#5f452c"), { at: [-0.6, 0.66, 1.27] }); yield;
  put(cabin, rbox(0.72, 0.72, 0.06, 0.02), paint("#ffe9a8", 0.35), { at: [0.75, 1.15, 1.27] }); yield;
  put(cabin, rbox(0.34, 0.85, 0.34, 0.03), paint("#9a958c", 0.95), { at: [1.05, 2.45, -0.5] }); yield;
  sign(cabin, "山中小屋", 1.25, [0, 1.78, 1.32], 0, "#5f452c", "#f6ead6"); yield;
  solid(-5.7, -3.6, 3.6, 3.1);
  // tent + campfire + logs
  const tent = new THREE.Group(); tent.position.set(1.8, 0, -3.9); tent.rotation.y = -0.4; g.add(tent); yield;
  for (const sd of [-1, 1])
    { put(tent, rbox(1.65, 0.05, 2.1, 0.02), paint("#e08a4c", 0.9), { at: [sd * 0.44, 0.72, 0], rot: [0, 0, -sd * 0.82] }); yield; }
  put(tent, rbox(1.15, 1.05, 0.05, 0.02), paint("#c9743a", 0.9), { at: [0, 0.52, 1.02] }); yield;
  put(tent, rbox(0.55, 0.8, 0.06, 0.02), paint("#6e4a2b", 0.9), { at: [0, 0.4, 1.04] }); yield;
  solid(1.8, -3.9, 1.9, 2.3);
  const fire = new THREE.Group(); fire.position.set(-0.6, 0, -3.1); g.add(fire); yield;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    rock(fire, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.34);
    yield;
  }
  for (let i = 0; i < 4; i++)
    { put(fire, cyl(0.055, 0.055, 0.72, 8), woodMat("#6e4a2b"), { at: [0, 0.1, 0], rot: [PI / 2, 0, i * 0.8] }); yield; }
  put(fire, sph(0.24, 12, 9), new THREE.MeshStandardMaterial({
    color: "#f2a541", roughness: 0.6, emissive: new THREE.Color("#e07a3f"), emissiveIntensity: 0.9,
  }), { at: [0, 0.3, 0], scale: [1, 1.45, 1], shadow: false }); yield;
  put(fire, sph(0.13, 10, 8), new THREE.MeshStandardMaterial({
    color: "#f6d488", roughness: 0.6, emissive: new THREE.Color("#f2c14e"), emissiveIntensity: 1,
  }), { at: [0, 0.36, 0], scale: [1, 1.6, 1], shadow: false }); yield;
  for (const [x, z, ry] of [[-1.75, -3.1, 0], [0.55, -3.1, 0], [-0.6, -1.95, PI / 2]] as const)
    { put(g, cyl(0.16, 0.16, 1.35, 10), woodMat("#8a5a3c"), { at: [x, 0.16, z], rot: [0, ry, PI / 2] }); yield; }
  solid(-0.6, -3.1, 1.5, 1.5);
  // stream + little bridge
  ground(g, 7.5, 1.15, "stone", [4.6, 0.015, -3.4]); yield;
  put(g, rbox(7.5, 0.05, 0.95, 0.02), paint("#7fb8cc", 0.25), { at: [4.6, 0.045, -3.4], shadow: false }); yield;
  const bridge = new THREE.Group(); bridge.position.set(3.4, 0, -3.4); g.add(bridge); yield;
  for (let i = 0; i < 5; i++)
    { put(bridge, rbox(0.85, 0.06, 0.3, 0.02), woodMat("#b98a5a"),
      { at: [0, 0.1 + Math.sin((i / 4) * PI) * 0.16, -0.62 + i * 0.31], rot: [Math.cos((i / 4) * PI) * 0.4, 0, 0] }); yield; }
  for (const sd of [-1, 1])
    { put(bridge, cyl(0.03, 0.03, 1.55, 8), woodMat("#8a5a3c"), { at: [sd * 0.4, 0.48, 0], rot: [PI / 2, 0, 0] }); yield; }
  // pines, picnic blanket
  pine(g, -8.3, -1.2, 1.25); pine(g, -8.6, 2.2, 1.0); pine(g, 8.5, -2.4, 1.2); yield;
  pine(g, 8.7, 4.6, 0.95); pine(g, -3.4, -5.6, 1.35); pine(g, 5.9, -5.8, 1.15); yield;
  tree(g, -7.9, 5.4, 1.05); yield;
  put(g, rbox(1.9, 0.035, 1.5, 0.02), paint("#c94f4f", 0.95), { at: [-3.6, 0.035, -0.9], shadow: false }); yield;
  put(g, rbox(1.7, 0.04, 1.3, 0.02), paint("#fdf6ec", 0.95), { at: [-3.6, 0.04, -0.9], shadow: false }); yield;
  rock(g, 7.6, -0.6, 0.9); rock(g, -8.4, -4.6, 1.15); bush(g, 4.9, 5.5, 1.0); bush(g, -6.2, 0.6, 0.9, "#f3d48a"); yield;
  stringLights(g, [-5.7, 2.6, -2.2], [1.8, 1.9, -3.2], 9); yield;
  return place;
}

function onsen(): DestinationPlace { const g = onsenSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in short steps; the value of the last `next()` is the place. */
export function* onsenSteps(): Generator<void, DestinationPlace> {
  const { place, g, solid } = base("onsen", "stone", "#f2c9d4", "溫泉旅館",
    "#5b7fa6", "溫泉小吃", ["#f6ead6", "#fdf6ec", "#e8dcc4", "#f2e6ce"]); yield;
  // bath house landmark
  const house = new THREE.Group(); house.position.set(-5.8, 0, -3.7); house.rotation.y = 0.3; g.add(house); yield;
  put(house, rbox(3.6, 2.0, 2.6, 0.04), paint("#f2e8d8", 0.9), { at: [0, 1.0, 0] }); yield;
  for (const sd of [-1, 1])
    { put(house, rbox(2.25, 0.1, 3.15, 0.03), paint("#4a5568", 0.85), { at: [sd * 0.92, 2.42, 0], rot: [0, 0, -sd * 0.52] }); yield; }
  put(house, rbox(0.34, 0.14, 3.2, 0.04), paint("#3a4454", 0.85), { at: [0, 2.86, 0] }); yield;
  put(house, rbox(0.95, 1.45, 0.07, 0.02), woodMat("#6e4a2b"), { at: [0, 0.74, 1.32] }); yield;
  put(house, rbox(0.6, 0.95, 0.05, 0.02), paint("#5b7fa6", 0.9), { at: [0, 1.12, 1.37] }); yield;
  for (const sd of [-1, 1])
    { put(house, rbox(0.8, 0.85, 0.06, 0.02), paint("#ffe9a8", 0.35), { at: [sd * 1.15, 1.2, 1.32] }); yield; }
  sign(house, "溫泉", 1.15, [0, 2.05, 1.36], 0, "#4a5568", "#f6ead6"); yield;
  solid(-5.8, -3.7, 4.1, 3.3);
  // open-air bath with steam
  const bath = new THREE.Group(); bath.position.set(0.6, 0, -3.5); g.add(bath); yield;
  put(bath, cyl(1.85, 1.95, 0.55, 22), paint("#8a8578", 0.95), { at: [0, 0.28, 0] }); yield;
  put(bath, cyl(1.62, 1.62, 0.1, 22), paint("#a8d8e2", 0.18), { at: [0, 0.56, 0], shadow: false }); yield;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    rock(bath, Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0.55 + (i % 3) * 0.14);
    yield;
  }
  for (let i = 0; i < 7; i++) {
    put(bath, sph(0.3 + (i % 3) * 0.12, 12, 9), new THREE.MeshStandardMaterial({
      color: "#ffffff", roughness: 1, transparent: true, opacity: 0.34,
    }), { at: [-1 + (i % 4) * 0.62, 1.0 + Math.floor(i / 4) * 0.42, -0.5 + (i % 3) * 0.45], shadow: false });
    yield;
  }
  solid(0.6, -3.5, 4.3, 4.0);
  // foot bath bench
  const foot = new THREE.Group(); foot.position.set(-3.7, 0, -0.7); foot.rotation.y = 0.5; g.add(foot); yield;
  put(foot, rbox(2.0, 0.42, 0.85, 0.04), woodMat("#8a5a3c"), { at: [0, 0.21, 0] }); yield;
  put(foot, rbox(1.8, 0.08, 0.62, 0.02), paint("#a8d8e2", 0.2), { at: [0, 0.44, 0.06], shadow: false }); yield;
  put(foot, rbox(2.0, 0.09, 0.4, 0.03), woodMat("#b98a5a"), { at: [0, 0.52, -0.42] }); yield;
  sign(foot, "足湯", 0.75, [0, 1.05, -0.55], 0, "#5b7fa6", "#fdf6ec"); yield;
  solid(-3.7, -0.7, 2.3, 1.2);
  // bamboo fence, stone lanterns, maple-ish trees
  fence(g, 4.6, -5.9, 7.5, 0, "#b9c49a"); yield;
  fence(g, -8.9, -0.5, 9, PI / 2, "#b9c49a"); yield;
  for (const [x, z] of [[-2.6, -2.2], [3.6, -1.9], [-6.9, 0.9]] as const) {
    const l = new THREE.Group(); l.position.set(x, 0, z); g.add(l);
    put(l, cyl(0.16, 0.2, 0.18, 10), paint("#9a958c", 0.95), { at: [0, 0.09, 0] });
    put(l, cyl(0.07, 0.09, 0.62, 9), paint("#aaa49a", 0.95), { at: [0, 0.48, 0] });
    put(l, rbox(0.34, 0.3, 0.34, 0.03), paint("#9a958c", 0.95), { at: [0, 0.94, 0] });
    put(l, sph(0.1, 10, 8), new THREE.MeshStandardMaterial({
      color: "#ffd9a0", roughness: 0.5, emissive: new THREE.Color("#ffb48a"), emissiveIntensity: 0.9,
    }), { at: [0, 0.94, 0], shadow: false });
    put(l, cyl(0.05, 0.3, 0.18, 4), paint("#8a8578", 0.95), { at: [0, 1.18, 0], rot: [0, PI / 4, 0] });
    yield;
  }
  tree(g, 8.4, -3.4, 1.15, "#c9743a"); tree(g, -8.5, 4.9, 1.0, "#d27f4a"); yield;
  pine(g, 7.9, 5.3, 0.95); bush(g, 3.2, 0.4, 0.9, "#f2c9d4"); bush(g, -6.4, 3.4, 1.0); yield;
  rock(g, 5.2, -4.9, 1.0); rock(g, -1.9, -5.5, 0.8); yield;
  stringLights(g, [-5.8, 2.7, -2.3], [0.6, 2.2, -3.5], 8, "#ffe0b8"); yield;
  return place;
}

function oldtown(): DestinationPlace { const g = oldtownSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in short steps; the value of the last `next()` is the place. */
export function* oldtownSteps(): Generator<void, DestinationPlace> {
  const { place, g, solid } = base("oldtown", "stone", "#c94f4f", "水鄉古鎮",
    "#c94f4f", "古鎮小吃", ["#e0a458", "#6b543c", "#f6ead6", "#e8dcc4"]); yield;
  // canal + stone bridge
  put(g, rbox(19, 0.06, 1.7, 0.02), paint("#6fa8b8", 0.22), { at: [0, 0.03, -3.3], shadow: false }); yield;
  for (let i = 0; i < 7; i++)
    { put(g, rbox(0.9, 0.035, 0.09, 0.015), paint("#dff2f6", 0.4),
      { at: [-7.5 + i * 2.5, 0.07, -3.55 + (i % 2) * 0.5], shadow: false }); yield; }
  const bridge = new THREE.Group(); bridge.position.set(0.2, 0, -3.3); g.add(bridge); yield;
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    put(bridge, rbox(1.5, 0.12, 0.34, 0.03), paint("#aaa49a", 0.95),
      { at: [0, 0.12 + Math.sin(t * PI) * 0.42, -1.05 + t * 2.1], rot: [Math.cos(t * PI) * 0.55, 0, 0] });
    yield;
  }
  for (const sd of [-1, 1]) {
    put(bridge, cyl(0.035, 0.035, 2.3, 8), paint("#9a958c", 0.95), { at: [sd * 0.68, 0.78, 0], rot: [PI / 2 - 0.18, 0, 0] });
    for (const pz of [-0.95, 0, 0.95])
      put(bridge, cyl(0.05, 0.06, 0.55, 8), paint("#9a958c", 0.95),
        { at: [sd * 0.68, 0.42 + Math.sin(((pz + 1.05) / 2.1) * PI) * 0.42, pz] });
    yield;
  }
  // tiled-roof shop row (landmark) + tea house
  const shopRow = (x: number, z: number, ry: number, wall: string, label: string) => {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
    put(s, rbox(3.4, 2.05, 2.3, 0.04), paint(wall, 0.92), { at: [0, 1.03, 0] });
    for (const sd of [-1, 1])
      put(s, rbox(2.15, 0.1, 2.85, 0.03), paint("#4a4a55", 0.9), { at: [sd * 0.88, 2.48, 0], rot: [0, 0, -sd * 0.5] });
    put(s, rbox(0.36, 0.15, 2.9, 0.04), paint("#3a3a44", 0.9), { at: [0, 2.92, 0] });
    for (const sd of [-1, 1])
      put(s, rbox(0.5, 0.16, 2.9, 0.04), paint("#4a4a55", 0.9), { at: [sd * 1.78, 2.14, 0], rot: [0, 0, sd * 0.22] });
    put(s, rbox(1.0, 1.5, 0.07, 0.02), woodMat("#5f452c"), { at: [-0.75, 0.76, 1.17] });
    put(s, rbox(1.15, 0.95, 0.06, 0.02), paint("#ffe9a8", 0.35), { at: [0.85, 1.12, 1.17] });
    for (let i = 0; i < 4; i++)
      put(s, rbox(0.045, 0.95, 0.03, 0.01), woodMat("#7a5a3a"), { at: [0.42 + i * 0.29, 1.12, 1.2] });
    sign(s, label, 1.5, [0, 1.92, 1.24], 0, "#3a2c22", "#f3d48a");
    for (const sd of [-1, 1]) {
      put(s, sph(0.17, 12, 10), paint("#c94f4f", 0.75), { at: [sd * 1.55, 1.72, 1.3], scale: [1, 1.18, 1] });
      put(s, cyl(0.012, 0.012, 0.3, 6), paint("#3a2c22", 0.9), { at: [sd * 1.55, 1.98, 1.3] });
    }
    solid(x, z, 3.9, 2.9);
  };
  shopRow(-5.9, -5.5, 0.12, "#f2e8d8", "老字號茶館"); yield;
  shopRow(-1.6, -5.7, 0, "#e8dcc4", "糖畫鋪"); yield;
  shopRow(2.9, -5.6, -0.1, "#f6ead6", "剪紙坊"); yield;
  shopRow(7.2, -5.4, -0.18, "#eee2cc", "油紙傘店"); yield;
  // black-awning boat on the canal
  const boat = new THREE.Group(); boat.position.set(-4.6, 0, -3.3); boat.rotation.y = 0.06; g.add(boat); yield;
  put(boat, rbox(2.5, 0.34, 0.85, 0.08), woodMat("#6e4a2b"), { at: [0, 0.18, 0] }); yield;
  put(boat, cyl(0.55, 0.55, 1.5, 14, true), paint("#3a3a44", 0.9), { at: [-0.2, 0.52, 0], rot: [0, 0, PI / 2] }); yield;
  put(boat, cyl(0.03, 0.03, 1.5, 8), woodMat("#8a5a3c"), { at: [1.35, 0.6, 0.3], rot: [0.5, 0, -0.7] }); yield;
  // tea tables, lantern strings, willow
  for (const [x, z] of [[-3.8, -1.2], [3.9, -1.4]] as const) {
    put(g, cyl(0.52, 0.52, 0.06, 16), woodMat("#8a5a3c"), { at: [x, 0.62, z] });
    put(g, cyl(0.05, 0.07, 0.6, 9), woodMat("#6e4a2b"), { at: [x, 0.31, z] });
    for (const sd of [-1, 1])
      put(g, cyl(0.19, 0.16, 0.42, 12), woodMat("#a97f4e"), { at: [x + sd * 0.72, 0.21, z] });
    put(g, cyl(0.09, 0.11, 0.14, 12), paint("#fdf6ec", 0.5), { at: [x, 0.72, z] });
    solid(x, z, 1.7, 1.1);
    yield;
  }
  stringLights(g, [-7.5, 2.9, -4.2], [0.2, 2.5, -2.2], 10, "#ffb48a"); yield;
  stringLights(g, [0.2, 2.5, -2.2], [7.5, 2.9, -4.2], 10, "#ffb48a"); yield;
  const willow = new THREE.Group(); willow.position.set(8.3, 0, -1.6); g.add(willow); yield;
  put(willow, cyl(0.1, 0.16, 1.5, 10), woodMat("#6e4a2b"), { at: [0, 0.75, 0], rot: [0, 0, 0.14] }); yield;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    put(willow, cyl(0.02, 0.05, 1.5, 6), leafMat("#7ab87f"),
      { at: [Math.cos(a) * 0.62 - 0.1, 1.55, Math.sin(a) * 0.62], rot: [Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42] });
    yield;
  }
  tree(g, -8.5, 1.4, 0.95, "#72906e"); bush(g, -6.8, 4.9, 0.95, "#c94f4f"); bush(g, 5.1, 5.6, 0.9); yield;
  return place;
}

function city(): DestinationPlace { const g = citySteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in short steps; the value of the last `next()` is the place. */
export function* citySteps(): Generator<void, DestinationPlace> {
  const { place, g, solid } = base("city", "pavement", "#e8a0a8", "市中心廣場",
    "#5b7fa6", "街角小吃", ["#c9a06a", "#e0a458", "#e8a0a8", "#e8dcc4"]); yield;
  // tower backdrop with lit windows
  const tower = (x: number, z: number, w: number, h: number, c: string) => {
    put(g, rbox(w, h, 2.2, 0.05), paint(c, 0.7), { at: [x, h / 2, z] });
    for (let r = 0; r < Math.floor(h / 0.62); r++)
      for (let i = 0; i < Math.floor(w / 0.52); i++)
        put(g, rbox(0.3, 0.36, 0.04, 0.01), paint((r + i) % 3 ? "#bfe0ea" : "#ffe9a8", 0.3),
          { at: [x - w / 2 + 0.36 + i * 0.52, 0.55 + r * 0.62, z + 1.12], shadow: false });
  };
  tower(-7.6, -6.2, 2.6, 6.4, "#8fa3b8"); tower(-4.2, -6.5, 3.0, 8.2, "#6b87a3"); yield;
  tower(-0.4, -6.6, 2.7, 7.0, "#93a7ba"); tower(3.2, -6.4, 3.2, 8.8, "#5b7fa6"); yield;
  tower(6.9, -6.2, 2.7, 6.0, "#8499ad"); yield;
  sign(g, "城市美術館", 2.2, [-4.2, 2.6, -5.32], 0, "#2c3e5a", "#f6ead6"); yield;
  // fountain
  const fountain = new THREE.Group(); fountain.position.set(0.3, 0, -3.2); g.add(fountain); yield;
  put(fountain, cyl(1.7, 1.85, 0.5, 24), paint("#c9c2b2", 0.9), { at: [0, 0.25, 0] }); yield;
  put(fountain, cyl(1.48, 1.48, 0.09, 24), paint("#7fc4d8", 0.18), { at: [0, 0.52, 0], shadow: false }); yield;
  put(fountain, cyl(0.16, 0.24, 0.95, 12), paint("#aaa49a", 0.9), { at: [0, 0.72, 0] }); yield;
  put(fountain, cyl(0.62, 0.4, 0.18, 16), paint("#c9c2b2", 0.9), { at: [0, 1.22, 0] }); yield;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    put(fountain, cyl(0.018, 0.03, 0.85, 6), paint("#dff2f6", 0.3),
      { at: [Math.cos(a) * 0.62, 1.05, Math.sin(a) * 0.62], rot: [Math.sin(a) * 0.72, 0, -Math.cos(a) * 0.72], shadow: false });
    yield;
  }
  put(fountain, sph(0.14, 12, 9), paint("#eaf7fc", 0.3), { at: [0, 1.48, 0], shadow: false }); yield;
  solid(0.3, -3.2, 3.9, 3.9);
  // cafe tables with umbrellas
  for (const [x, z, c] of [[-4.3, -1.5, "#c94f4f"], [4.6, -1.7, "#5b7fa6"]] as const) {
    put(g, cyl(0.5, 0.5, 0.05, 16), paint("#fdf6ec", 0.5), { at: [x, 0.66, z] });
    put(g, cyl(0.035, 0.035, 1.9, 8), paint("#8a8f96", 0.5), { at: [x, 0.95, z] });
    put(g, cyl(0.08, 1.05, 0.42, 14, true), paint(c, 0.9), { at: [x, 1.95, z] });
    for (const sd of [-1, 1]) {
      put(g, rbox(0.44, 0.06, 0.44, 0.02), paint("#4a4a55", 0.7), { at: [x + sd * 0.78, 0.44, z] });
      put(g, rbox(0.44, 0.5, 0.05, 0.02), paint("#4a4a55", 0.7), { at: [x + sd * 0.98, 0.72, z], rot: [0, 0, sd * 0.12] });
    }
    put(g, cyl(0.07, 0.09, 0.11, 12), paint("#fdf6ec", 0.5), { at: [x + 0.18, 0.74, z + 0.1] });
    solid(x, z, 2.2, 1.3);
    yield;
  }
  // sculpture, planters, street trees
  const sculpture = new THREE.Group(); sculpture.position.set(-6.4, 0, -2.6); g.add(sculpture); yield;
  put(sculpture, rbox(0.9, 0.5, 0.9, 0.04), paint("#aaa49a", 0.9), { at: [0, 0.25, 0] }); yield;
  put(sculpture, torus(0.52, 0.13, 10, 26), paint("#d6a757", 0.3), { at: [0, 1.25, 0], rot: [0.4, 0.6, 0] }); yield;
  put(sculpture, sph(0.24, 14, 10), paint("#c8694a", 0.4), { at: [0.1, 1.3, 0.1] }); yield;
  solid(-6.4, -2.6, 1.2, 1.2);
  for (const [x, z] of [[-8.2, 1.8], [8.3, 0.6], [-3.2, 5.9], [6.8, 5.7]] as const) {
    put(g, rbox(1.15, 0.5, 1.15, 0.04), paint("#9a958c", 0.9), { at: [x, 0.25, z] });
    tree(g, x, z, 0.92, "#5f8a5a");
    solid(x, z, 1.3, 1.3);
    yield;
  }
  bush(g, 2.6, 1.9, 0.85, "#e8a0a8"); bush(g, -2.2, -0.4, 0.8, "#f3d48a"); yield;
  stringLights(g, [-4.3, 2.5, -1.5], [4.6, 2.5, -1.7], 11); yield;
  return place;
}

function farm(): DestinationPlace { const g = farmSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
function* tractor(g: THREE.Group, solid: (x: number, z: number, w: number, d: number) => void): Generator<void, void> {
  const tractor = new THREE.Group(); tractor.position.set(-7.6, 0, 3.1); tractor.rotation.y = 0.9; g.add(tractor); yield;
  put(tractor, rbox(0.85, 0.55, 1.5, 0.08), paint("#c94f4f", 0.5), { at: [0, 0.72, 0.25] }); yield;
  put(tractor, rbox(0.8, 0.75, 0.75, 0.06), paint("#a9cbd9", 0.3), { at: [0, 1.32, -0.42] }); yield;
  put(tractor, rbox(0.88, 0.08, 0.85, 0.03), paint("#b34f38", 0.6), { at: [0, 1.74, -0.42] }); yield;
  for (const sd of [-1, 1]) {
    put(tractor, cyl(0.46, 0.46, 0.24, 18), paint("#26262c", 0.92), { at: [sd * 0.48, 0.46, -0.55], rot: [0, 0, PI / 2] });
    put(tractor, cyl(0.28, 0.28, 0.18, 16), paint("#26262c", 0.92), { at: [sd * 0.44, 0.28, 0.78], rot: [0, 0, PI / 2] });
    put(tractor, cyl(0.2, 0.2, 0.26, 14), paint("#f2c14e", 0.6), { at: [sd * 0.48, 0.46, -0.55], rot: [0, 0, PI / 2] });
    yield;
  }
  solid(-7.6, 3.1, 1.7, 2.2);
}

/** The same in short steps; the value of the last `next()` is the place. */
export function* farmSteps(): Generator<void, DestinationPlace> {
  const { place, g, solid } = base("farm", "grass", "#f3d48a", "鄉村農場",
    "#c94f4f", "農場小吃", ["#fdf6ec", "#c94f4f", "#f2c14e", "#e0a458"]); yield;
  // red barn landmark
  const barn = new THREE.Group(); barn.position.set(-5.9, 0, -3.8); barn.rotation.y = 0.28; g.add(barn); yield;
  put(barn, rbox(3.7, 2.2, 2.9, 0.04), paint("#b34f38", 0.85), { at: [0, 1.1, 0] }); yield;
  for (const sd of [-1, 1])
    { put(barn, rbox(2.35, 0.1, 3.35, 0.03), paint("#6e4a2b", 0.9), { at: [sd * 0.98, 2.72, 0], rot: [0, 0, -sd * 0.52] }); yield; }
  put(barn, rbox(1.5, 1.7, 0.08, 0.02), woodMat("#8a5a3c"), { at: [0, 0.86, 1.47] }); yield;
  for (const sd of [-1, 1])
    { put(barn, rbox(0.09, 2.05, 0.04, 0.015), paint("#fdf6ec", 0.8), { at: [0, 0.86, 1.52], rot: [0, 0, sd * 0.72] }); yield; }
  put(barn, rbox(0.85, 0.85, 0.07, 0.02), paint("#fdf6ec", 0.8), { at: [0, 2.15, 1.47] }); yield;
  put(barn, cyl(0.42, 0.42, 2.6, 14), paint("#c9c2b2", 0.7), { at: [2.35, 1.3, -0.6] }); yield;
  put(barn, sph(0.44, 14, 10), paint("#aaa49a", 0.7), { at: [2.35, 2.62, -0.6], scale: [1, 0.62, 1] }); yield;
  sign(barn, "開心農場", 1.6, [0, 1.95, 1.52], 0, "#fdf6ec", "#b34f38"); yield;
  solid(-5.9, -3.8, 4.4, 3.5);
  // sunflower patch + vegetable rows + strawberry bed
  for (let i = 0; i < 14; i++) {
    const x = 3.4 + (i % 5) * 0.85, z = -5.2 + Math.floor(i / 5) * 0.8;
    put(g, cyl(0.025, 0.035, 1.25, 7), leafMat("#4b6b44"), { at: [x, 0.62, z] });
    put(g, cyl(0.21, 0.21, 0.06, 14), paint("#6b4a2f", 0.9), { at: [x, 1.32, z], rot: [PI / 2 - 0.35, 0, 0] });
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * PI * 2;
      put(g, sph(0.09, 8, 6), paint("#f2c14e", 0.85),
        { at: [x + Math.cos(a) * 0.26, 1.32 + Math.sin(a) * 0.26, z + 0.05], scale: [1, 1, 0.4], shadow: false });
    }
    yield;
  }
  const vegBed = (x: number, z: number, crop: string, fruit?: string) => {
    put(g, rbox(2.6, 0.3, 1.15, 0.04), woodMat("#8a5a3c"), { at: [x, 0.15, z] });
    put(g, rbox(2.44, 0.12, 0.98, 0.03), paint("#6e4a2b", 0.95), { at: [x, 0.34, z] });
    for (let i = 0; i < 6; i++) {
      const px = x - 1.0 + (i % 3) * 1.0, pz = z - 0.26 + Math.floor(i / 3) * 0.52;
      put(g, sph(0.24, 11, 8), leafMat(crop), { at: [px, 0.52, pz], scale: [1.15, 0.75, 1] });
      if (fruit) for (let j = 0; j < 3; j++)
        put(g, sph(0.06, 8, 6), paint(fruit, 0.7),
          { at: [px - 0.14 + j * 0.14, 0.58, pz + 0.16], shadow: false });
    }
    solid(x, z, 2.8, 1.35);
  };
  vegBed(0.4, -3.6, "#5f9a5a", "#c94f4f"); yield;
  vegBed(0.4, -1.9, "#7ab87f"); yield;
  vegBed(-3.9, -0.9, "#4b7a44", "#e88ca0"); yield;
  // cow + hay bales + tractor
  const cow = new THREE.Group(); cow.position.set(6.9, 0, -2.9); cow.rotation.y = -0.7; g.add(cow); yield;
  put(cow, rbox(1.25, 0.72, 0.62, 0.16), paint("#fdf6ec", 0.9), { at: [0, 0.82, 0] }); yield;
  put(cow, sph(0.3, 12, 9), paint("#4a423c", 0.9), { at: [-0.25, 0.95, 0.28], scale: [1.2, 0.8, 0.35] }); yield;
  put(cow, sph(0.24, 12, 9), paint("#4a423c", 0.9), { at: [0.38, 0.78, -0.28], scale: [1.1, 0.8, 0.35] }); yield;
  put(cow, rbox(0.42, 0.44, 0.4, 0.1), paint("#fdf6ec", 0.9), { at: [0.82, 0.92, 0] }); yield;
  put(cow, rbox(0.3, 0.24, 0.34, 0.08), paint("#f2c9d4", 0.9), { at: [1.06, 0.8, 0] }); yield;
  for (const sd of [-1, 1]) {
    put(cow, sph(0.045, 8, 6), paint("#2e2c34", 0.6), { at: [1.0, 1.02, sd * 0.16], shadow: false });
    put(cow, rbox(0.2, 0.07, 0.12, 0.03), paint("#f2c9d4", 0.9), { at: [0.72, 1.08, sd * 0.3], rot: [sd * 0.5, 0, 0] });
    for (const fx of [-0.45, 0.45])
      put(cow, cyl(0.07, 0.06, 0.52, 9), paint("#fdf6ec", 0.9), { at: [fx, 0.26, sd * 0.2] });
    yield;
  }
  put(cow, sph(0.2, 11, 8), paint("#f2c9d4", 0.9), { at: [-0.42, 0.48, 0], scale: [1, 0.8, 1] }); yield;
  put(cow, cyl(0.025, 0.04, 0.62, 7), paint("#fdf6ec", 0.9), { at: [-0.68, 0.78, 0], rot: [0, 0, 0.35] }); yield;
  solid(6.9, -2.9, 1.9, 1.1);
  for (const [x, z] of [[-7.8, 0.4], [5.3, 4.9], [-1.8, 5.7]] as const) {
    put(g, cyl(0.42, 0.42, 0.75, 16), paint("#e8cf8a", 0.95), { at: [x, 0.42, z], rot: [0, 0, PI / 2] });
    put(g, torus(0.42, 0.025, 6, 20), paint("#c9a857", 0.95), { at: [x, 0.42, z], rot: [0, PI / 2, 0] });
    solid(x, z, 1.0, 1.0);
    yield;
  }
  yield* tractor(g, solid);
  fence(g, 5.6, -0.9, 5.5, 0.25); fence(g, -8.9, -1.5, 7, PI / 2); yield;
  tree(g, 8.6, 2.6, 1.1); tree(g, -8.7, -5.4, 1.0, "#72906e"); yield;
  bush(g, 2.9, 5.8, 0.95, "#f3d48a"); yield;
  return place;
}

function island(): DestinationPlace { const g = islandSteps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same in short steps; the value of the last `next()` is the place. */
export function* islandSteps(): Generator<void, DestinationPlace> {
  const { place, g, solid } = base("island", "sand", "#7fb3b0", "小島碼頭",
    "#7fb3b0", "島上小吃", ["#7a9a5a", "#c98a6a", "#f2c14e", "#e8d44b"]); yield;
  // water ring + jetty + boat
  put(g, rbox(19, 0.05, 3.4, 0.02), paint("#4fa8c4", 0.2), { at: [0, 0.025, -5.1], shadow: false }); yield;
  for (let i = 0; i < 8; i++)
    { put(g, rbox(1.0, 0.035, 0.1, 0.015), paint("#dff2f6", 0.4),
      { at: [-8 + i * 2.3, 0.06, -4.5 - (i % 2) * 0.9], shadow: false }); yield; }
  const jetty = new THREE.Group(); jetty.position.set(-5.6, 0, -4.6); g.add(jetty); yield;
  for (let i = 0; i < 6; i++)
    { put(jetty, rbox(1.15, 0.07, 0.42, 0.02), woodMat("#b98a5a"), { at: [0, 0.32, 0.9 - i * 0.44] }); yield; }
  for (const sd of [-1, 1]) { for (const pz of [0.8, -0.4, -1.5])
    put(jetty, cyl(0.06, 0.07, 0.55, 8), woodMat("#7a5a3a"), { at: [sd * 0.5, 0.1, pz] }); yield; }
  const boat = new THREE.Group(); boat.position.set(-3.7, 0, -5.3); boat.rotation.y = 0.5; g.add(boat); yield;
  put(boat, rbox(2.3, 0.42, 0.85, 0.1), paint("#fdf6ec", 0.6), { at: [0, 0.3, 0] }); yield;
  put(boat, rbox(2.34, 0.12, 0.89, 0.04), paint("#c94f4f", 0.6), { at: [0, 0.5, 0] }); yield;
  put(boat, cyl(0.035, 0.045, 1.9, 8), woodMat("#8a5a3c"), { at: [0.1, 1.35, 0] }); yield;
  put(boat, rbox(0.04, 1.25, 0.85, 0.015), paint("#fdf6ec", 0.9), { at: [0.1, 1.45, 0.42], rot: [0, 0, 0.1] }); yield;
  // palms + hammock
  palm(g, -7.9, -1.8, 1.15, 0.2); palm(g, 8.2, -2.2, 1.05, -0.18); yield;
  palm(g, 8.6, 3.4, 0.95, -0.12); palm(g, -8.6, 4.2, 1.0, 0.14); yield;
  palm(g, 3.9, -3.6, 0.9, 0.1); yield;
  const hammock = new THREE.Group(); hammock.position.set(-4.4, 0, -2.9); hammock.rotation.y = 0.55; g.add(hammock); yield;
  palm(hammock, -1.55, 0, 0.92, 0.22); palm(hammock, 1.55, 0, 0.92, -0.22); yield;
  put(hammock, rbox(2.35, 0.06, 0.85, 0.03), paint("#e88ca0", 0.95), { at: [0, 0.72, 0], rot: [0, 0, 0.04] }); yield;
  for (let i = 0; i < 5; i++)
    { put(hammock, rbox(0.3, 0.07, 0.87, 0.02), paint(i % 2 ? "#fdf6ec" : "#7fb3b0", 0.95),
      { at: [-0.95 + i * 0.48, 0.73, 0] }); yield; }
  solid(-4.4, -2.9, 3.4, 1.4);
  // tiki hut landmark
  const hut = new THREE.Group(); hut.position.set(5.9, 0, -4.3); hut.rotation.y = -0.35; g.add(hut); yield;
  put(hut, rbox(2.7, 1.7, 2.2, 0.04), woodMat("#b98a5a"), { at: [0, 0.85, 0] }); yield;
  put(hut, cyl(0.15, 2.25, 1.15, 9), paint("#c9a857", 0.95), { at: [0, 2.28, 0] }); yield;
  put(hut, rbox(0.85, 1.3, 0.07, 0.02), woodMat("#6e4a2b"), { at: [-0.5, 0.66, 1.12] }); yield;
  put(hut, rbox(0.8, 0.7, 0.06, 0.02), paint("#ffe9a8", 0.35), { at: [0.7, 1.1, 1.12] }); yield;
  sign(hut, "珍珠小店", 1.35, [0, 1.78, 1.16], 0, "#6e4a2b", "#f6ead6"); yield;
  solid(5.9, -4.3, 3.2, 2.8);
  // coral rocks, shells, beach chairs
  rock(g, 1.6, -4.4, 0.85); rock(g, -8.2, -4.7, 1.0); yield;
  for (let i = 0; i < 10; i++) {
    put(g, sph(0.09, 9, 7), paint(i % 2 ? "#f2c9d4" : "#fdf6ec", 0.8),
      { at: [-7 + i * 1.5, 0.05, -3.1 + (i % 3) * 0.35], scale: [1, 0.45, 0.85], shadow: false });
    yield;
  }
  for (const [x, z, c] of [[2.9, 2.9, "#7fb3b0"], [4.1, 2.6, "#e88ca0"]] as const) {
    const chair = new THREE.Group(); chair.position.set(x, 0, z); chair.rotation.y = PI + 0.3; g.add(chair);
    put(chair, rbox(0.62, 0.07, 1.25, 0.03), paint(c, 0.9), { at: [0, 0.34, 0.18], rot: [0.16, 0, 0] });
    put(chair, rbox(0.62, 0.75, 0.07, 0.03), paint(c, 0.9), { at: [0, 0.62, -0.52], rot: [-0.62, 0, 0] });
    for (const sd of [-1, 1])
      put(chair, rbox(0.06, 0.34, 1.1, 0.02), woodMat("#c9a06a"), { at: [sd * 0.3, 0.17, 0.1] });
    solid(x, z, 0.85, 1.5);
    yield;
  }
  bush(g, -6.6, 1.8, 0.9, "#e88ca0"); bush(g, 7.4, 5.6, 0.95, "#f3d48a"); yield;
  stringLights(g, [-4.4, 2.3, -2.9], [5.9, 2.5, -4.3], 11, "#ffe0b8"); yield;
  return place;
}

export const DESTINATION_BUILDERS: Record<string, () => DestinationPlace> = {
  mountain, onsen, oldtown, city, farm, island,
};
export const DESTINATION_STEPS = { mountain: mountainSteps, onsen: onsenSteps, oldtown: oldtownSteps, city: citySteps, farm: farmSteps, island: islandSteps };
