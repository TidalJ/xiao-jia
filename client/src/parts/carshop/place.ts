/* 車行 — a bright showroom: sedan, SUV, hatchback, the small EV, a
   scooter and an e-bike on display platforms with price signs, a sales
   desk, charging posts and a wash corner. Buy here, then the vehicle
   parks at the front door at home. */
import * as THREE from "three";
import { VEHICLE_MODELS } from "../../vehicles";
import { cyl, put, rbox, sph, torus, type Anchor } from "../shared/kit";
import { buildVehicle } from "../car/carModel";
import { ground, lampPost, paint, sign, tree, bush, woodMat } from "../travel/sceneKit";

const PI = Math.PI;
type Rect = [number, number, number, number];
export interface CarshopPlace {
  group: THREE.Group; size: [number, number]; obstacles: Rect[];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
}
const anchor = (name: string, x: number, z: number, facing: number): Anchor =>
  ({ name, at: [x, 0, z], facing, pose: "stand", approach: [x, z] });

/** In short steps, so that the picture goes on meanwhile. */
export function* buildCarshop(): Generator<void, CarshopPlace> {
  const g = new THREE.Group(); g.name = "carshop";
  const obstacles: Rect[] = [];
  const solid = (x: number, z: number, w: number, d: number) => { obstacles.push([x, z, w, d]); };
  ground(g, 20, 14, "pavement"); yield;
  // showroom shell: back + side walls, glass front, sign band
  const wallMat = paint("#f2ede2", 0.85); yield;
  put(g, rbox(19, 3.1, 0.22, 0.04), wallMat, { at: [0, 1.55, -6.4] }); yield;
  for (const sd of [-1, 1])
    { put(g, rbox(0.22, 3.1, 12.6, 0.04), wallMat, { at: [sd * 9.4, 1.55, -0.1] }); yield; }
  put(g, rbox(19, 0.85, 0.24, 0.04), paint("#2c4a6e", 0.6), { at: [0, 2.72, 6.15] }); yield;
  sign(g, "小團小鼠車行", 4.6, [0, 2.72, 6.32], 0, "#2c4a6e", "#fdf6ec"); yield;
  for (let i = 0; i < 7; i++) {
    const x = -8.4 + i * 2.8;
    if (Math.abs(x) < 1.6) continue; // entrance gap
    put(g, rbox(2.55, 2.25, 0.05, 0.02), new THREE.MeshStandardMaterial({
      color: "#bfe0ea", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32,
    }), { at: [x, 1.13, 6.15], shadow: false });
    put(g, rbox(0.09, 2.3, 0.09, 0.02), paint("#3a3f44", 0.5), { at: [x - 1.35, 1.15, 6.15] });
    yield;
  }
  solid(0, -6.4, 19, 0.6);
  // ceiling light strips
  for (let i = 0; i < 4; i++)
    { put(g, rbox(3.4, 0.06, 0.3, 0.02), new THREE.MeshStandardMaterial({
      color: "#fff6e0", roughness: 0.5, emissive: new THREE.Color("#ffe9b8"), emissiveIntensity: 0.9,
    }), { at: [-6.3 + i * 4.2, 3.05, -1.5], shadow: false }); yield; }
  // display platforms with the six vehicles
  const spotsAt: [number, number, number][] = [
    [-6.2, -3.4, 0.5], [-1.9, -3.7, 0.25], [2.5, -3.7, -0.25], [6.7, -3.4, -0.5],
    [-4.6, 1.9, 0.9], [4.9, 1.9, -0.9],
  ];
  VEHICLE_MODELS.forEach((model, i) => {
    const [x, z, ry] = spotsAt[i]!;
    const small = model.kind === "ebike";
    put(g, cyl(small ? 1.25 : 2.15, small ? 1.35 : 2.28, 0.16, 28), paint(i % 2 ? "#e8e2d2" : "#dfe9e2", 0.7),
      { at: [x, 0.08, z] });
    put(g, torus(small ? 1.25 : 2.15, 0.035, 8, 36), paint("#d6a757", 0.35), { at: [x, 0.17, z], rot: [PI / 2, 0, 0] });
    const vehicle = buildVehicle(model.shape, model.colors[i % model.colors.length]!);
    vehicle.position.set(x, 0.16, z);
    vehicle.rotation.y = ry;
    g.add(vehicle);
    sign(g, `${model.name} $${model.price}`, small ? 1.7 : 2.1, [x, 0.62, z + (small ? 1.35 : 2.25)], 0, "#fff8ec", "#2c4a6e");
    put(g, cyl(0.03, 0.04, 0.62, 8), paint("#3a3f44", 0.6), { at: [x, 0.31, z + (small ? 1.38 : 2.28)] });
    solid(x, z, small ? 2.2 : 4.0, small ? 2.2 : 4.0);
  }); yield;
  // sales desk + chairs + plant
  const desk = new THREE.Group(); desk.position.set(0, 0, 4.3); g.add(desk); yield;
  put(desk, rbox(2.6, 0.78, 0.8, 0.04), woodMat("#8a5a3c"), { at: [0, 0.39, 0] }); yield;
  put(desk, rbox(2.74, 0.07, 0.92, 0.02), paint("#fdf6ec", 0.5), { at: [0, 0.82, 0] }); yield;
  put(desk, rbox(0.62, 0.42, 0.04, 0.015), paint("#2e2c34", 0.4), { at: [-0.6, 1.1, -0.12], rot: [-0.12, 0.3, 0] }); yield;
  put(desk, rbox(0.5, 0.05, 0.36, 0.015), paint("#fdf6ec", 0.8), { at: [0.55, 0.88, 0.05], rot: [0, 0.2, 0] }); yield;
  sign(desk, "買車 · 加油充電 · 洗車", 2.0, [0, 1.45, -0.3], 0, "#2c4a6e", "#fdf6ec"); yield;
  solid(0, 4.3, 3.0, 1.2);
  // charging posts + fuel pump + wash corner
  for (const [x, label, color] of [[-8.2, "充電樁", "#7fb3b0"], [8.2, "加油站", "#c94f4f"]] as const) {
    put(g, rbox(0.55, 1.25, 0.45, 0.06), paint(color, 0.5), { at: [x, 0.63, 3.6] });
    put(g, rbox(0.4, 0.34, 0.04, 0.02), paint("#2e2c34", 0.35), { at: [x, 0.95, 3.84] });
    put(g, sph(0.06, 10, 8), new THREE.MeshStandardMaterial({
      color: "#a8e6a1", roughness: 0.4, emissive: new THREE.Color("#7ac74f"), emissiveIntensity: 0.9,
    }), { at: [x, 1.32, 3.6], shadow: false });
    sign(g, label, 1.05, [x, 1.72, 3.6], 0, "#fff8ec", "#433b31");
    solid(x, 3.6, 0.9, 0.9);
    yield;
  }
  const wash = new THREE.Group(); wash.position.set(-8.1, 0, -0.6); g.add(wash); yield;
  put(wash, rbox(1.7, 0.08, 2.6, 0.03), paint("#a9cbd9", 0.6), { at: [0, 0.04, 0] }); yield;
  for (const sd of [-1, 1]) {
    put(wash, cyl(0.05, 0.06, 1.9, 9), paint("#5b7fa6", 0.5), { at: [sd * 0.8, 0.95, -1.1] });
    put(wash, cyl(0.16, 0.16, 1.15, 12), paint("#7fb3b0", 0.9), { at: [sd * 0.62, 0.85, 0.35] });
    yield;
  }
  put(wash, rbox(1.75, 0.14, 0.2, 0.04), paint("#5b7fa6", 0.5), { at: [0, 1.95, -1.1] }); yield;
  sign(wash, "洗車區", 1.0, [0, 2.3, -1.1], 0, "#5b7fa6", "#fdf6ec"); yield;
  solid(-8.1, -0.6, 2.0, 3.0);
  tree(g, -8.8, 5.6, 0.9); tree(g, 8.8, 5.6, 0.9); yield;
  bush(g, -3.4, 5.9, 0.85); bush(g, 3.4, 5.9, 0.85); yield;
  lampPost(g, -6.8, 5.8); lampPost(g, 6.8, 5.8); yield;
  const people = [
    { kind: "cashier", at: anchor("salesman", 0, 3.45, 0), does: "talk" },
    { kind: "shopper", at: anchor("customer", -2.6, 0.4, 2.4), does: "phone" },
  ]; yield;
  return { group: g, size: [20, 14], obstacles, spots: {}, people };
}
