/* Vehicle models: sedan / SUV / hatchback / small EV / scooter / e-bike
   / bus, built from rounded forms with glass, lights, mirrors, wheels
   with hubcaps, seats and seatbelts inside — readable as real vehicles,
   not colour blocks. Facing +Z (front towards +Z), origin on the ground
   at the centre. The trunk lid is named "mv-trunk" so it can open. */
import * as THREE from "three";
import { cyl, put, rbox, sph, torus } from "../shared/kit";

const PI = Math.PI;
const mats = new Map<string, THREE.MeshStandardMaterial>();
function paint(hex: string, rough = 0.42, metal = 0.12): THREE.MeshStandardMaterial {
  const key = `${hex}|${rough}|${metal}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    mats.set(key, m);
  }
  return m;
}
const glassMat = new THREE.MeshStandardMaterial({
  color: "#bfe0ea", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55,
});
const tyreMat = paint("#26262c", 0.92, 0);
const chromeMat = paint("#d8dde2", 0.22, 0.85);
const seatMat = paint("#5a4a42", 0.95, 0);
const beltMat = paint("#2e2c34", 0.9, 0);

export type CarShape = "sedan" | "suv" | "hatch" | "mini" | "scooter" | "bike" | "bus";

function wheel(parent: THREE.Object3D, x: number, z: number, r: number, w = 0.16): THREE.Group {
  const g = new THREE.Group(); g.position.set(x, r, z); parent.add(g);
  put(g, cyl(r, r, w, 22), tyreMat, { rot: [0, 0, PI / 2] });
  put(g, cyl(r * 0.58, r * 0.58, w + 0.015, 18), chromeMat, { rot: [0, 0, PI / 2] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    put(g, rbox(0.035, r * 0.95, w + 0.03, 0.01), paint("#8a8f96", 0.35, 0.7),
      { at: [0, 0, 0], rot: [a, 0, 0] });
  }
  put(g, sph(r * 0.2, 10, 8), chromeMat, { at: [x > 0 ? w / 2 : -w / 2, 0, 0] });
  return g;
}

function seat(parent: THREE.Object3D, x: number, z: number, withBelt = true): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, rbox(0.5, 0.14, 0.5, 0.05), seatMat, { at: [0, 0.52, 0] });
  put(g, rbox(0.5, 0.62, 0.13, 0.05), seatMat, { at: [0, 0.86, -0.24], rot: [-0.14, 0, 0] });
  put(g, rbox(0.26, 0.16, 0.1, 0.04), seatMat, { at: [0, 1.26, -0.3], rot: [-0.14, 0, 0] });
  if (withBelt) {
    put(g, rbox(0.055, 0.72, 0.02, 0.008), beltMat,
      { at: [x > 0 ? 0.1 : -0.1, 0.92, 0.02], rot: [0.1, 0, x > 0 ? -0.62 : 0.62] });
    put(g, rbox(0.07, 0.09, 0.03, 0.01), chromeMat, { at: [x > 0 ? -0.16 : 0.16, 0.62, 0.08] });
  }
}

/** Child safety seat in the back, with harness straps. */
export function childSeat(parent: THREE.Object3D, x: number, z: number): THREE.Group {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, rbox(0.44, 0.16, 0.44, 0.05), paint("#e8a0b4", 0.95), { at: [0, 0.6, 0] });
  put(g, rbox(0.44, 0.58, 0.13, 0.05), paint("#e8a0b4", 0.95), { at: [0, 0.92, -0.2], rot: [-0.16, 0, 0] });
  put(g, rbox(0.3, 0.18, 0.1, 0.04), paint("#f6c9d4", 0.95), { at: [0, 1.24, -0.26], rot: [-0.16, 0, 0] });
  for (const sd of [-1, 1]) {
    put(g, rbox(0.05, 0.42, 0.02, 0.008), beltMat, { at: [sd * 0.1, 0.94, -0.1], rot: [0.12, 0, sd * 0.18] });
    put(g, rbox(0.09, 0.34, 0.3, 0.04), paint("#f6c9d4", 0.95), { at: [sd * 0.24, 0.82, -0.05] });
  }
  put(g, rbox(0.09, 0.11, 0.03, 0.01), paint("#c94f4f", 0.5), { at: [0, 0.72, 0.02] });
  return g;
}

function carBody(shape: "sedan" | "suv" | "hatch" | "mini", color: string): THREE.Group {
  const g = new THREE.Group();
  const body = paint(color, 0.32, 0.25);
  const dims = {
    sedan: { w: 1.62, len: 3.9, bodyH: 0.52, bodyY: 0.52, cabinLen: 1.95, cabinH: 0.52, cabinZ: -0.18, wheelR: 0.33, wheelZ: 1.28 },
    suv: { w: 1.74, len: 3.95, bodyH: 0.66, bodyY: 0.62, cabinLen: 2.35, cabinH: 0.62, cabinZ: -0.28, wheelR: 0.38, wheelZ: 1.3 },
    hatch: { w: 1.58, len: 3.35, bodyH: 0.54, bodyY: 0.54, cabinLen: 1.95, cabinH: 0.54, cabinZ: -0.32, wheelR: 0.32, wheelZ: 1.08 },
    mini: { w: 1.42, len: 2.75, bodyH: 0.56, bodyY: 0.54, cabinLen: 1.7, cabinH: 0.56, cabinZ: -0.12, wheelR: 0.29, wheelZ: 0.88 },
  }[shape];
  const { w, len, bodyH, bodyY, cabinLen, cabinH, cabinZ, wheelR, wheelZ } = dims;
  // lower body with rounded shoulders, bonnet slope, bumpers
  put(g, rbox(w, bodyH, len, 0.16), body, { at: [0, bodyY, 0] });
  put(g, rbox(w * 0.94, bodyH * 0.55, len * 0.34, 0.12), body,
    { at: [0, bodyY + bodyH * 0.32, len * 0.36], rot: [0.1, 0, 0] });
  put(g, rbox(w * 1.01, 0.2, 0.24, 0.08), body, { at: [0, 0.34, len / 2 - 0.02] });
  put(g, rbox(w * 1.01, 0.2, 0.24, 0.08), body, { at: [0, 0.34, -len / 2 + 0.02] });
  // cabin: glasshouse with pillars and roof
  const cabinY = bodyY + bodyH / 2 + cabinH / 2 - 0.04;
  put(g, rbox(w * 0.88, cabinH, cabinLen, 0.14), glassMat, { at: [0, cabinY, cabinZ], shadow: false });
  put(g, rbox(w * 0.9, 0.09, cabinLen * 0.92, 0.04), body, { at: [0, cabinY + cabinH / 2 + 0.02, cabinZ] });
  for (const sd of [-1, 1]) {
    put(g, rbox(0.07, cabinH, 0.09, 0.03), body, { at: [sd * w * 0.43, cabinY, cabinZ + cabinLen * 0.42], rot: [0.32, 0, 0] });
    put(g, rbox(0.07, cabinH, 0.09, 0.03), body, { at: [sd * w * 0.43, cabinY, cabinZ - cabinLen * 0.44], rot: [-0.24, 0, 0] });
    put(g, rbox(0.06, cabinH * 0.92, 0.07, 0.02), body, { at: [sd * w * 0.44, cabinY, cabinZ + 0.05] });
    // mirrors, door handles, side trim
    put(g, rbox(0.16, 0.1, 0.06, 0.03), body, { at: [sd * (w / 2 + 0.09), cabinY + 0.08, cabinZ + cabinLen * 0.4] });
    put(g, rbox(0.03, 0.035, 0.2, 0.012), chromeMat, { at: [sd * (w / 2 + 0.005), bodyY + 0.16, cabinZ + 0.42] });
    put(g, rbox(0.03, 0.035, 0.2, 0.012), chromeMat, { at: [sd * (w / 2 + 0.005), bodyY + 0.16, cabinZ - 0.5] });
    put(g, rbox(0.025, 0.05, len * 0.82, 0.01), chromeMat, { at: [sd * (w / 2 + 0.002), 0.42, 0] });
  }
  // grille, headlights, taillights, plates
  put(g, rbox(w * 0.52, 0.16, 0.05, 0.03), paint("#2e2c34", 0.5, 0.4), { at: [0, 0.52, len / 2 + 0.06] });
  for (const sd of [-1, 1]) {
    put(g, rbox(0.34, 0.13, 0.06, 0.04), paint("#fdf3c8", 0.18, 0.3), { at: [sd * w * 0.34, 0.62, len / 2 + 0.05] });
    put(g, sph(0.045, 10, 8), paint("#fff8dc", 0.15, 0.2), { at: [sd * w * 0.34, 0.62, len / 2 + 0.09], shadow: false });
    put(g, rbox(0.36, 0.11, 0.05, 0.035), paint("#c94f4f", 0.3, 0.2), { at: [sd * w * 0.34, 0.66, -len / 2 - 0.04] });
  }
  put(g, rbox(0.44, 0.13, 0.03, 0.01), paint("#fdf6ec", 0.5), { at: [0, 0.36, len / 2 + 0.11] });
  put(g, rbox(0.44, 0.13, 0.03, 0.01), paint("#fdf6ec", 0.5), { at: [0, 0.42, -len / 2 - 0.09] });
  // wheels + arches
  for (const sd of [-1, 1]) for (const fz of [-1, 1]) {
    wheel(g, sd * (w / 2 - 0.04), fz * wheelZ, wheelR);
    put(g, torus(wheelR + 0.045, 0.035, 8, 20, PI), paint("#3a3a42", 0.8),
      { at: [sd * (w / 2 + 0.01), wheelR, fz * wheelZ], rot: [0, PI / 2, 0] });
  }
  // interior: dashboard, steering wheel, front seats, back bench
  const interior = new THREE.Group(); interior.name = "mv-interior"; g.add(interior);
  put(interior, rbox(w * 0.8, 0.16, 0.34, 0.05), paint("#4a423c", 0.85), { at: [0, bodyY + bodyH / 2 + 0.08, cabinZ + cabinLen * 0.4] });
  const dashY = bodyY + bodyH / 2 + 0.08, dashZ = cabinZ + cabinLen * 0.4;
  // instrument cluster behind the wheel: two dials with needles
  put(interior, rbox(0.42, 0.17, 0.04, 0.03), paint("#22242a", 0.5), { at: [-w * 0.24, dashY + 0.1, dashZ - 0.14], rot: [-0.35, 0, 0] });
  for (const sd of [-1, 1]) {
    put(interior, cyl(0.055, 0.055, 0.015, 18), paint("#eef2f4", 0.35),
      { at: [-w * 0.24 + sd * 0.1, dashY + 0.11, dashZ - 0.165], rot: [PI / 2 - 0.35, 0, 0], shadow: false });
    put(interior, rbox(0.008, 0.045, 0.008, 0.002), paint("#c94f4f", 0.5),
      { at: [-w * 0.24 + sd * 0.1, dashY + 0.12, dashZ - 0.175], rot: [0, 0, sd * 0.7], shadow: false });
  }
  // centre touchscreen with a map-like glow, air vents, hazard button
  put(interior, rbox(0.34, 0.22, 0.03, 0.015), paint("#17181c", 0.3), { at: [0.02, dashY + 0.12, dashZ - 0.15], rot: [-0.3, 0, 0] });
  put(interior, rbox(0.3, 0.18, 0.012, 0.008), new THREE.MeshStandardMaterial({
    color: "#bfe3ee", roughness: 0.25, emissive: new THREE.Color("#7fb8cc"), emissiveIntensity: 0.55,
  }), { at: [0.02, dashY + 0.12, dashZ - 0.168], rot: [-0.3, 0, 0], shadow: false });
  put(interior, rbox(0.05, 0.16, 0.012, 0.005), paint("#7fae72", 0.8), { at: [-0.06, dashY + 0.12, dashZ - 0.175], rot: [-0.3, 0, 0.4], shadow: false });
  for (const sd of [-1, 1])
    put(interior, rbox(0.16, 0.05, 0.03, 0.01), paint("#2e2c34", 0.6), { at: [sd * w * 0.33, dashY + 0.08, dashZ - 0.16] });
  put(interior, sph(0.02, 9, 7), paint("#c94f4f", 0.45), { at: [0.02, dashY - 0.02, dashZ - 0.17], shadow: false });
  // rear-view mirror + sun visors
  put(interior, rbox(0.3, 0.09, 0.025, 0.02), paint("#22242a", 0.45), { at: [0, dashY + 0.52, dashZ + 0.05] });
  put(interior, rbox(0.27, 0.07, 0.01, 0.008), chromeMat, { at: [0, dashY + 0.52, dashZ + 0.035], shadow: false });
  for (const sd of [-1, 1])
    put(interior, rbox(0.34, 0.02, 0.16, 0.01), paint("#e9e2d2", 0.9), { at: [sd * w * 0.24, dashY + 0.58, dashZ + 0.02], rot: [0.5, 0, 0] });
  const wheelG = new THREE.Group(); wheelG.name = "mv-wheel";
  wheelG.position.set(-w * 0.24, bodyY + bodyH / 2 + 0.22, cabinZ + cabinLen * 0.3);
  wheelG.rotation.x = 0.5; interior.add(wheelG);
  put(wheelG, torus(0.17, 0.025, 8, 22), beltMat, {});
  put(wheelG, rbox(0.3, 0.035, 0.03, 0.01), beltMat, {});
  put(wheelG, sph(0.045, 10, 8), chromeMat, {});
  for (const sd of [-1, 1]) {
    const door = new THREE.Group(); door.name = sd < 0 ? "mv-door-l" : "mv-door-r";
    door.position.set(sd * (w / 2 + 0.01), bodyY + 0.28, cabinZ + cabinLen * 0.38);
    g.add(door);
    put(door, rbox(0.035, bodyH * 0.92, cabinLen * 0.42, 0.02), body, { at: [0, 0, -cabinLen * 0.21] });
    put(door, rbox(0.03, cabinH * 0.8, cabinLen * 0.36, 0.02), glassMat, { at: [0, bodyH * 0.62, -cabinLen * 0.21], shadow: false });
  }
  seat(interior, -w * 0.24, cabinZ + 0.32);
  seat(interior, w * 0.24, cabinZ + 0.32);
  put(interior, rbox(w * 0.78, 0.15, 0.52, 0.05), seatMat, { at: [0, 0.54, cabinZ - cabinLen * 0.32] });
  put(interior, rbox(w * 0.78, 0.55, 0.13, 0.05), seatMat, { at: [0, 0.86, cabinZ - cabinLen * 0.32 - 0.26], rot: [-0.14, 0, 0] });
  // trunk lid (opens for groceries)
  const trunk = new THREE.Group();
  trunk.name = "mv-trunk";
  trunk.position.set(0, bodyY + bodyH / 2 - 0.02, cabinZ - cabinLen / 2 - 0.06);
  g.add(trunk);
  const lidLen = Math.max(0.42, len / 2 + cabinZ - cabinLen / 2 - 0.1);
  put(trunk, rbox(w * 0.86, 0.07, lidLen, 0.03), body, { at: [0, 0.02, -lidLen / 2] });
  g.userData.seatY = 0.59;
  g.userData.frontZ = cabinZ + 0.32;
  g.userData.backZ = cabinZ - cabinLen * 0.32;
  g.userData.seatX = w * 0.24;
  g.userData.len = len;
  g.userData.w = w;
  return g;
}

function scooter(color: string): THREE.Group {
  const g = new THREE.Group();
  const body = paint(color, 0.35, 0.2);
  wheel(g, 0, 0.62, 0.21, 0.09);
  wheel(g, 0, -0.58, 0.2, 0.09);
  put(g, rbox(0.34, 0.1, 0.85, 0.04), body, { at: [0, 0.3, -0.05] }); // floorboard
  put(g, rbox(0.4, 0.62, 0.16, 0.07), body, { at: [0, 0.62, 0.48], rot: [-0.22, 0, 0] }); // leg shield
  put(g, rbox(0.42, 0.34, 0.62, 0.1), body, { at: [0, 0.52, -0.42] }); // rear body
  put(g, rbox(0.4, 0.13, 0.78, 0.06), seatMat, { at: [0, 0.78, -0.3] }); // long seat
  put(g, cyl(0.025, 0.025, 0.5, 8), chromeMat, { at: [0, 0.92, 0.5], rot: [0.35, 0, 0] });
  put(g, cyl(0.022, 0.022, 0.52, 8), beltMat, { at: [0, 1.14, 0.42], rot: [0, 0, PI / 2] });
  for (const sd of [-1, 1]) {
    put(g, cyl(0.012, 0.012, 0.2, 6), chromeMat, { at: [sd * 0.24, 1.24, 0.42], rot: [0, 0, sd * 0.5] });
    put(g, sph(0.055, 10, 8), chromeMat, { at: [sd * 0.3, 1.33, 0.42], scale: [1.25, 0.85, 0.4] });
  }
  put(g, sph(0.085, 14, 10), paint("#fdf3c8", 0.2, 0.3), { at: [0, 0.94, 0.56], scale: [1, 1, 0.6] });
  put(g, rbox(0.16, 0.07, 0.04, 0.02), paint("#c94f4f", 0.3), { at: [0, 0.66, -0.74] });
  // front basket with a baguette and greens
  const basket = new THREE.Group(); basket.position.set(0, 0.72, 0.72); g.add(basket);
  put(basket, rbox(0.4, 0.3, 0.3, 0.03), paint("#a97f4e", 0.9), { at: [0, 0, 0] });
  put(basket, rbox(0.44, 0.05, 0.34, 0.02), paint("#8a5a3c", 0.9), { at: [0, 0.16, 0] });
  put(basket, cyl(0.035, 0.045, 0.5, 8), paint("#e0a458", 0.8), { at: [0.1, 0.32, 0], rot: [0.5, 0, -0.3] });
  put(basket, sph(0.11, 10, 8), paint("#7ab87f", 0.9), { at: [-0.1, 0.24, 0.04] });
  g.userData.seatY = 0.85;
  g.userData.frontZ = -0.08;
  g.userData.backZ = -0.52;
  g.userData.seatX = 0;
  g.userData.len = 1.7;
  g.userData.w = 0.55;
  return g;
}

function ebike(color: string): THREE.Group {
  const g = new THREE.Group();
  const frame = paint(color, 0.35, 0.35);
  wheel(g, 0, 0.68, 0.34, 0.06);
  wheel(g, 0, -0.68, 0.34, 0.06);
  const tube = (x: number, y: number, z: number, len: number, rx: number) =>
    put(g, cyl(0.028, 0.028, len, 8), frame, { at: [x, y, z], rot: [rx, 0, 0] });
  tube(0, 0.62, 0.18, 1.05, 1.18);   // down tube
  tube(0, 0.86, 0.05, 1.05, PI / 2 - 0.12); // top tube
  tube(0, 0.66, -0.28, 0.72, 0.42);  // seat tube
  tube(0, 0.55, -0.5, 0.62, 1.05);   // chain stay
  put(g, cyl(0.03, 0.03, 0.55, 8), chromeMat, { at: [0, 0.82, 0.62], rot: [0.32, 0, 0] });
  put(g, cyl(0.02, 0.02, 0.5, 8), beltMat, { at: [0, 1.08, 0.54], rot: [0, 0, PI / 2] });
  put(g, rbox(0.24, 0.07, 0.3, 0.03), seatMat, { at: [0, 0.98, -0.42] });
  put(g, rbox(0.3, 0.05, 0.42, 0.02), chromeMat, { at: [0, 0.72, -0.72] }); // rear rack
  put(g, rbox(0.16, 0.3, 0.42, 0.04), paint("#3a3f44", 0.6), { at: [0, 0.52, -0.05], rot: [0.2, 0, 0] }); // battery
  put(g, cyl(0.11, 0.11, 0.05, 14), chromeMat, { at: [0, 0.36, -0.18], rot: [0, 0, PI / 2] });
  const basket = new THREE.Group(); basket.position.set(0, 0.82, 0.82); g.add(basket);
  put(basket, rbox(0.38, 0.28, 0.3, 0.03), paint("#a97f4e", 0.9), { at: [0, 0, 0] });
  put(basket, sph(0.1, 10, 8), paint("#e58aa5", 0.9), { at: [0.08, 0.2, 0] });
  put(basket, sph(0.09, 10, 8), paint("#f2c14e", 0.9), { at: [-0.09, 0.19, 0.03] });
  g.userData.seatY = 1.02;
  g.userData.frontZ = -0.42;
  g.userData.backZ = -0.72;
  g.userData.seatX = 0;
  g.userData.len = 1.9;
  g.userData.w = 0.5;
  return g;
}

function bus(): THREE.Group {
  const g = new THREE.Group();
  const body = paint("#7fb3b0", 0.4, 0.15);
  put(g, rbox(1.9, 1.55, 5.2, 0.18), body, { at: [0, 1.12, 0] });
  put(g, rbox(1.94, 0.34, 5.24, 0.1), paint("#fdf6ec", 0.5), { at: [0, 0.52, 0] });
  put(g, rbox(1.7, 0.62, 0.06, 0.03), glassMat, { at: [0, 1.42, 2.6], shadow: false });
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      put(g, rbox(0.04, 0.55, 0.72, 0.03), glassMat, { at: [sd * 0.96, 1.45, 1.7 - i * 0.92], shadow: false });
    put(g, rbox(0.3, 0.14, 0.06, 0.04), paint("#fdf3c8", 0.2), { at: [sd * 0.62, 0.72, 2.62] });
    put(g, rbox(0.16, 0.2, 0.05, 0.03), body, { at: [sd * 1.06, 1.62, 2.45] });
  }
  put(g, rbox(1.2, 0.26, 0.05, 0.02), paint("#2e2c34", 0.5), { at: [0, 1.86, 2.6] });
  // cabin interior, kept solid in the inside view: dash, wheel, seats
  const interior = new THREE.Group(); interior.name = "mv-interior"; g.add(interior);
  put(interior, rbox(1.7, 0.34, 0.4, 0.06), paint("#4a423c", 0.85), { at: [0, 1.05, 2.25] });
  put(interior, rbox(0.4, 0.2, 0.04, 0.03), paint("#22242a", 0.5), { at: [-0.5, 1.3, 2.08], rot: [-0.35, 0, 0] });
  for (const sd of [-1, 1])
    put(interior, cyl(0.06, 0.06, 0.015, 18), paint("#eef2f4", 0.35),
      { at: [-0.5 + sd * 0.11, 1.31, 2.06], rot: [PI / 2 - 0.35, 0, 0], shadow: false });
  const wheelG = new THREE.Group(); wheelG.name = "mv-wheel";
  wheelG.position.set(-0.5, 1.32, 1.95); wheelG.rotation.x = 0.5; interior.add(wheelG);
  put(wheelG, torus(0.21, 0.028, 8, 24), beltMat, {});
  put(wheelG, rbox(0.38, 0.04, 0.03, 0.01), beltMat, {});
  put(wheelG, sph(0.05, 10, 8), chromeMat, {});
  put(interior, rbox(0.34, 0.22, 0.03, 0.015), paint("#17181c", 0.3), { at: [0.25, 1.32, 2.08], rot: [-0.3, 0, 0] });
  put(interior, rbox(0.3, 0.18, 0.012, 0.008), new THREE.MeshStandardMaterial({
    color: "#bfe3ee", roughness: 0.25, emissive: new THREE.Color("#7fb8cc"), emissiveIntensity: 0.55,
  }), { at: [0.25, 1.32, 2.065], rot: [-0.3, 0, 0], shadow: false });
  for (let r = 0; r < 4; r++) for (const sd of [-1, 1]) {
    put(interior, rbox(0.62, 0.14, 0.5, 0.05), seatMat, { at: [sd * 0.45, 0.78, 1.2 - r * 0.95] });
    put(interior, rbox(0.62, 0.62, 0.13, 0.05), seatMat, { at: [sd * 0.45, 1.12, 0.92 - r * 0.95], rot: [-0.12, 0, 0] });
  }
  for (const sd of [-1, 1]) for (const fz of [-1, 1])
    wheel(g, sd * 0.88, fz * 1.75, 0.42, 0.2);
  g.userData.seatY = 0.95;
  g.userData.frontZ = 1.2;
  g.userData.backZ = 0.2;
  g.userData.seatX = 0.45;
  g.userData.len = 5.2;
  g.userData.w = 1.9;
  return g;
}

export function buildVehicle(shape: CarShape, color: string): THREE.Group {
  if (shape === "scooter") return scooter(color);
  if (shape === "bike") return ebike(color);
  if (shape === "bus") return bus();
  return carBody(shape, color);
}
