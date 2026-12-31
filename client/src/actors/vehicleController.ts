/* ------------------------------------------------------------------ */
/* Live 3D Vehicle, Road Scenery & Boarding/Driving Sequence          */
/* controller extracted from actors.ts.                               */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { AreaId } from "../journey";
import { buildBaby } from "../parts/characters/baby";
import { buildShu, buildTuan } from "../parts/characters";
import type { PersonCharacter } from "../parts/characters/types";
import { buildVehicle, childSeat, type CarShape } from "../parts/car/carModel";
import { getPregnancyVisual } from "../pregnancy";
import { parkingOf } from "../town/town";
import { vehicleModel, type Garage } from "../vehicles";

interface DriveSeq {
  mode: "depart" | "arrive";
  t: number;
  shape: CarShape;
  baby: boolean;
  carX: number;
  carZ: number;
  seated: boolean;
  done: boolean;
}

interface VehicleState {
  coupleRoots: { tuan: THREE.Object3D; shu: THREE.Object3D };
  vehicle: THREE.Group;
  road: THREE.Group;
  vehicleKey: string;
  vehicleMesh: THREE.Group | null;
  driveClones: { tuan: PersonCharacter; shu: PersonCharacter } | null;
  driveBelts: THREE.Object3D[];
  driveSeq: DriveSeq | null;
  roadBuilt: boolean;
  checkT: number;
  fadedShell: { mesh: THREE.Mesh; material: THREE.Material }[];
}

function readGarage(): { shape: CarShape; color: string; baby: boolean } | null {
  try {
    const garage = JSON.parse(localStorage.getItem("home-vehicles") ?? "{}") as Partial<Garage>;
    const active = garage.owned?.find((v) => v.uid === garage.activeUid) ?? garage.owned?.[0];
    if (!active) return null;
    const model = vehicleModel(active.modelId);
    if (!model) return null;
    return { shape: model.shape, color: active.color, baby: getPregnancyVisual().stage === "born" };
  } catch { return null; }
}

function buildVehicleMesh(shape: CarShape, color: string, baby: boolean, babyFigure = true): THREE.Group {
  const mesh = buildVehicle(shape, color);
  if (baby && shape !== "scooter" && shape !== "bike" && shape !== "bus") {
    childSeat(mesh, (mesh.userData.seatX as number) || 0.4, mesh.userData.backZ as number);
    if (babyFigure) {
      const seatBaby = buildBaby({ blanket: "#f6c9d4", seed: 7 });
      seatBaby.group.scale.setScalar(0.72);
      seatBaby.group.position.set((mesh.userData.seatX as number) || 0.4, 0.78, (mesh.userData.backZ as number) + 0.05);
      seatBaby.group.rotation.x = -0.55;
      mesh.add(seatBaby.group);
    }
  }
  return mesh;
}

function populateRoadScenery(road: THREE.Group): void {
  const mat = (hex: string, rough = 0.9) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
  const box = (w: number, h: number, d: number, hex: string, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex));
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true;
    road.add(m); return m;
  };
  box(76, 0.06, 3.6, "#4a4a52", 8, -0.03, 0);
  box(76, 0.09, 0.9, "#cfc4ae", 8, -0.015, -2.25);
  box(76, 0.09, 0.9, "#cfc4ae", 8, -0.015, 2.25);
  box(76, 0.04, 2.6, "#8fbf7f", 8, -0.04, -4.1);
  box(76, 0.04, 2.6, "#8fbf7f", 8, -0.04, 4.1);
  for (let x = -28; x < 46; x += 2.2) box(1.1, 0.02, 0.14, "#fdf6ec", x, 0.012, 0);
  const treeCols = ["#6d9a62", "#7fae72", "#e8a8bc", "#5c8a54"];
  for (let i = 0; i < 16; i++) {
    const x = -26 + i * 4.6 + (i % 3) * 0.7;
    for (const sd of [-1, 1]) {
      if ((i + (sd > 0 ? 1 : 0)) % 3 === 2) continue;
      const z = sd * (4.6 + (i % 2) * 0.8);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.1, 8), mat("#7a5230"));
      trunk.position.set(x, 0.55, z); trunk.castShadow = true; road.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.85 + (i % 3) * 0.16, 14, 11), mat(treeCols[i % 4]!, 0.95));
      crown.position.set(x, 1.75, z); crown.castShadow = true; road.add(crown);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = -24 + i * 8.5;
    for (const sd of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 8), mat("#3a3f44", 0.6));
      pole.position.set(x, 1.25, sd * 2.7); road.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 9),
        new THREE.MeshStandardMaterial({ color: "#fff6e0", emissive: new THREE.Color("#ffe9b8"), emissiveIntensity: 1.1 }));
      lamp.position.set(x, 2.58, sd * 2.7); road.add(lamp);
    }
  }
  const houseCols = ["#f3e2c8", "#e8d5e0", "#d5e4d8", "#f6e8d3", "#dde6f0"];
  for (let i = 0; i < 7; i++) {
    const x = -22 + i * 10.5;
    for (const sd of [-1, 1]) {
      if ((i + (sd > 0 ? 2 : 0)) % 3 === 1) continue;
      const z = sd * 8.6;
      box(3.6, 2.2, 3.0, houseCols[i % 5]!, x, 1.1, z);
      const roof = box(4.0, 0.16, 2.1, "#a85a44", x, 2.55, z - sd * 0.72);
      roof.rotation.x = sd * 0.62;
      const roof2 = box(4.0, 0.16, 2.1, "#a85a44", x, 2.55, z + sd * 0.72);
      roof2.rotation.x = -sd * 0.62;
      for (const ox of [-0.9, 0.9]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.06),
          new THREE.MeshStandardMaterial({ color: "#ffe9b8", emissive: new THREE.Color("#ffdf9e"), emissiveIntensity: 0.7 }));
        win.position.set(x + ox, 1.25, z - sd * 1.53); road.add(win);
      }
      box(0.75, 1.5, 0.08, "#7a4a30", x, 0.75, z - sd * 1.53);
    }
  }
}

function walkRoadClone(
  clone: PersonCharacter, carX: number, carZ: number,
  from: [number, number], to: [number, number], k: number, dt: number,
): void {
  const x = from[0] + (to[0] - from[0]) * k;
  const z = from[1] + (to[1] - from[1]) * k;
  clone.root.position.set(x - carX, 0, z - carZ);
  clone.root.rotation.y = Math.atan2(to[0] - from[0], to[1] - from[1]);
  clone.setPose("stand");
  clone.setAction(null);
  clone.update(dt, k > 0 && k < 1 ? 1.25 : 0, clone.root.rotation.y);
}

function ensureClones(s: VehicleState): { tuan: PersonCharacter; shu: PersonCharacter } {
  if (!s.driveClones) {
    s.driveClones = { tuan: buildTuan(), shu: buildShu() };
    s.driveClones.tuan.nameTag.visible = false;
    s.driveClones.shu.nameTag.visible = false;
  }
  return s.driveClones;
}

function setVehicleDoors(mesh: THREE.Group | null, open: number): void {
  for (const name of ["mv-door-l", "mv-door-r"]) {
    const door = mesh?.getObjectByName(name);
    if (door) door.rotation.y = (name === "mv-door-l" ? -1 : 1) * open * 0.85;
  }
}

function fadeShell(s: VehicleState, inside: boolean): void {
  for (const f of s.fadedShell) f.mesh.material = f.material;
  s.fadedShell = [];
  if (!inside || !s.vehicleMesh) return;
  const people = new Set<THREE.Object3D>();
  if (s.driveClones) {
    s.driveClones.tuan.root.traverse((o) => people.add(o));
    s.driveClones.shu.root.traverse((o) => people.add(o));
  }
  s.vehicleMesh.getObjectByName("mv-interior")?.traverse((o) => people.add(o));
  s.vehicleMesh.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || people.has(o)) return;
    const mat = o.material as THREE.MeshStandardMaterial;
    if (!mat || mat.transparent) return;
    s.fadedShell.push({ mesh: o, material: mat });
    const faded = mat.clone();
    faded.transparent = true; faded.opacity = 0.14; faded.depthWrite = false;
    o.material = faded;
  });
}

function seatDriveClones(s: VehicleState, shape: CarShape, baby: boolean): void {
  const clones = ensureClones(s);
  const mesh = s.vehicleMesh!;
  const { seatX, frontZ, backZ, seatY } = mesh.userData as { seatX: number; frontZ: number; backZ: number; seatY: number };
  const bike = shape === "scooter" || shape === "bike";
  const seat = (clone: PersonCharacter, x: number, z: number) => {
    clone.setPose("sit"); clone.setOutfit("outing");
    clone.root.position.set(x, seatY - 0.08, z); clone.root.rotation.set(0, 0, 0); clone.root.visible = true;
    mesh.add(clone.root);
    if (!bike) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.62, 0.02), new THREE.MeshStandardMaterial({ color: "#2e2c34", roughness: 0.9 }));
      belt.position.set(x > 0 ? -0.06 : 0.06, 0.78, 0.17);
      belt.rotation.z = x > 0 ? 0.62 : -0.62;
      clone.root.add(belt);
      s.driveBelts.push(belt);
    }
  };
  seat(clones.tuan, bike ? 0 : -seatX, frontZ);
  seat(clones.shu, bike ? 0 : seatX, bike ? backZ : frontZ);
  clones.tuan.setAction("push");
  clones.shu.setAction(baby && shape === "bus" ? "holdBaby" : "talk");
  if (baby && shape === "bus") {
    const held = buildBaby({ blanket: "#f6c9d4", seed: 7 });
    held.group.scale.setScalar(0.72); held.group.position.set(0, 0.62, 0.3); held.group.rotation.set(-0.5, Math.PI / 2, 0.25);
    clones.shu.root.add(held.group);
    s.driveBelts.push(held.group);
  }
}

function initDriveScene(s: VehicleState, shape: CarShape, color: string, baby: boolean, at: [number, number], startX: number): void {
  if (!s.roadBuilt) { s.roadBuilt = true; populateRoadScenery(s.road); }
  for (const b of s.driveBelts) b.removeFromParent();
  s.driveBelts = [];
  s.vehicle.clear();
  s.vehicleMesh = buildVehicleMesh(shape, color, baby);
  s.vehicle.add(s.vehicleMesh);
  s.vehicle.position.set(startX, 0, at[1]);
  s.vehicle.rotation.y = Math.PI / 2;
  s.vehicle.visible = true;
  s.road.position.set(at[0], 0, at[1]);
  s.road.visible = true;
  s.coupleRoots.tuan.visible = false;
  s.coupleRoots.shu.visible = false;
}

function stepDepartSeq(s: VehicleState, seq: DriveSeq, dt: number,
  doorSide: (sd: number) => [number, number], wheel: THREE.Object3D | undefined): void {
  const clones = ensureClones(s);
  const t = seq.t;
  const busIn = seq.shape === "bus" ? 2.2 : 0;
  if (seq.shape === "bus" && t < busIn) {
    s.vehicle.position.x = seq.carX - 17 + 17 * (1 - Math.pow(1 - t / busIn, 3));
  }
  const boardT = t - busIn;
  if (boardT >= 0 && boardT < 2.6 && !seq.seated) {
    const k = Math.min(1, boardT / 2.6), ease = k * k * (3 - 2 * k);
    walkRoadClone(clones.tuan, seq.carX, seq.carZ, [seq.carX - 3.4, seq.carZ + 1.43], doorSide(1), ease, dt);
    walkRoadClone(clones.shu, seq.carX, seq.carZ, [seq.carX - 3.4, seq.carZ - 1.43], doorSide(-1), ease, dt);
    setVehicleDoors(s.vehicleMesh, Math.max(0, Math.min(1, (boardT - 1.7) / 0.7)));
  } else if (boardT >= 2.6 && !seq.seated) {
    seq.seated = true; seatDriveClones(s, seq.shape, seq.baby);
  }
  if (seq.seated) {
    clones.tuan.update(dt, 0, 0); clones.shu.update(dt, 0, 0);
    const driveT = boardT - 3.6;
    setVehicleDoors(s.vehicleMesh, driveT < 0 ? Math.max(0, 1 - (boardT - 2.9) / 0.6) : 0);
    if (driveT >= 0) {
      const k = Math.min(1, driveT / 4.6);
      s.vehicle.position.x = seq.carX + 30 * k * k * (0.35 + 0.65 * k);
      s.vehicle.position.y = Math.abs(Math.sin(t * 9)) * 0.012;
      if (wheel) wheel.rotation.z = Math.sin(t * 1.7) * 0.55;
    }
    if (boardT > 8.8 && !seq.done) { seq.done = true; s.driveSeq = null; s.road.visible = false; }
  }
}

function stepArriveSeq(s: VehicleState, seq: DriveSeq, dt: number,
  doorSide: (sd: number) => [number, number], wheel: THREE.Object3D | undefined): void {
  const clones = ensureClones(s);
  const t = seq.t;
  if (t < 3.8) {
    const k = 1 - Math.pow(1 - t / 3.8, 3);
    s.vehicle.position.x = seq.carX - 17 + 17 * k;
    s.vehicle.position.y = Math.abs(Math.sin(t * 9)) * 0.012 * (1 - k);
    if (wheel) wheel.rotation.z = Math.sin(t * 1.7) * 0.55 * (1 - k);
    clones.tuan.update(dt, 0, 0); clones.shu.update(dt, 0, 0);
  } else if (t < 4.6) {
    s.vehicle.position.x = seq.carX; s.vehicle.position.y = 0;
    setVehicleDoors(s.vehicleMesh, Math.min(1, (t - 3.8) / 0.6));
    clones.tuan.update(dt, 0, 0); clones.shu.update(dt, 0, 0);
  } else if (t < 7.0) {
    if (seq.seated) {
      seq.seated = false;
      for (const b of s.driveBelts) b.removeFromParent();
      s.driveBelts = [];
      for (const clone of [clones.tuan, clones.shu]) { clone.setPose("stand"); clone.setAction(null); s.road.add(clone.root); }
    }
    const k = Math.min(1, (t - 4.6) / 2.4), ease = k * k * (3 - 2 * k);
    walkRoadClone(clones.tuan, seq.carX, seq.carZ, doorSide(1), [seq.carX - 3.4, seq.carZ + 1.43], ease, dt);
    walkRoadClone(clones.shu, seq.carX, seq.carZ, doorSide(-1), [seq.carX - 3.4, seq.carZ - 1.43], ease, dt);
    setVehicleDoors(s.vehicleMesh, Math.max(0, 1 - (t - 5.4) / 0.7));
  } else if (!seq.done) {
    seq.done = true; s.driveSeq = null; s.road.visible = false;
    clones.tuan.root.visible = false; clones.shu.root.visible = false;
    s.coupleRoots.tuan.visible = true; s.coupleRoots.shu.visible = true;
    s.vehicleKey = "";
  }
}

function updateVehicleState(s: VehicleState, dt: number, area: AreaId): void {
  const seq = s.driveSeq;
  if (seq) {
    seq.t += dt;
    const mesh = s.vehicleMesh!;
    const { frontZ, w } = mesh.userData as { frontZ: number; w: number };
    const doorSide = (sd: number): [number, number] => [s.vehicle.position.x + frontZ, seq.carZ + sd * ((w || 1.6) / 2 + 0.62)];
    const wheel = mesh.getObjectByName("mv-wheel");
    if (seq.mode === "depart") stepDepartSeq(s, seq, dt, doorSide, wheel);
    else stepArriveSeq(s, seq, dt, doorSide, wheel);
    return;
  }
  s.checkT -= dt;
  if (s.checkT > 0) return;
  s.checkT = 0.5;
  const want = readGarage();
  const away = area !== "town" && localStorage.getItem("home-arrival") === "vehicle";
  const [sx, sz] = parkingOf(away ? area : "home");
  const spot = { x: sx, y: away && area === "upstairs" ? -2.82 : 0, z: sz };
  const key = want ? `${want.shape}|${want.color}|${want.baby}|${spot.x}|${spot.z}` : "";
  if (key === s.vehicleKey) return;
  s.vehicleKey = key;
  s.vehicle.clear();
  s.vehicleMesh = null;
  if (!want) { s.vehicle.visible = false; return; }
  const bayMat = new THREE.MeshStandardMaterial({ color: "#fdf6ec", roughness: 0.9 });
  for (const sd of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.02, 0.09), bayMat);
    line.position.set(0, 0.012, sd * 1.05);
    s.vehicle.add(line);
  }
  s.vehicleMesh = buildVehicleMesh(want.shape, want.color, want.baby, false);
  s.vehicle.add(s.vehicleMesh);
  s.vehicle.position.set(spot.x, spot.y, spot.z);
  s.vehicle.rotation.y = Math.PI / 2;
  s.vehicle.visible = true;
}

export class VehicleController {
  private readonly s: VehicleState;
  get vehicle(): THREE.Group { return this.s.vehicle; }
  get road(): THREE.Group { return this.s.road; }
  get active(): boolean { return this.s.driveSeq !== null; }

  constructor(coupleRoots: { tuan: THREE.Object3D; shu: THREE.Object3D }) {
    this.s = {
      coupleRoots, vehicle: new THREE.Group(), road: new THREE.Group(), vehicleKey: "",
      vehicleMesh: null, driveClones: null, driveBelts: [], driveSeq: null, roadBuilt: false, checkT: 0, fadedShell: [],
    };
  }

  vehicleFocus(): THREE.Vector3 | null {
    return this.s.driveSeq ? new THREE.Vector3(this.s.vehicle.position.x, 0.85, this.s.vehicle.position.z) : null;
  }
  setTrunkOpen(open: boolean): void {
    const trunk = this.s.vehicleMesh?.getObjectByName("mv-trunk");
    if (trunk) trunk.rotation.x = open ? -0.95 : 0;
  }
  setDriveInside(inside: boolean): void { fadeShell(this.s, inside); }
  startDepart(shape: CarShape, color: string, baby: boolean, at: [number, number]): void {
    initDriveScene(this.s, shape, color, baby, at, shape === "bus" ? at[0] - 17 : at[0]);
    const clones = ensureClones(this.s);
    for (const [clone, dz] of [[clones.tuan, 2.6], [clones.shu, -2.6]] as const) {
      clone.setPose("stand"); clone.setOutfit("outing"); clone.setAction(null);
      clone.root.rotation.set(0, Math.PI / 2, 0); clone.root.visible = true;
      this.s.road.add(clone.root); clone.root.position.set(-3.4, 0, dz * 0.55);
    }
    this.s.driveSeq = { mode: "depart", t: 0, shape, baby, carX: at[0], carZ: at[1], seated: false, done: false };
  }
  startDrive(shape: CarShape, color: string, baby: boolean, at: [number, number]): void {
    initDriveScene(this.s, shape, color, baby, at, at[0] - 17);
    seatDriveClones(this.s, shape, baby);
    this.s.driveSeq = { mode: "arrive", t: 0, shape, baby, carX: at[0], carZ: at[1], seated: true, done: false };
  }
  update(dt: number, area: AreaId): void { updateVehicleState(this.s, dt, area); }
}
