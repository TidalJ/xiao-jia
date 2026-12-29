/* 醫院 — a real hospital for 小鼠's pregnancy journey.
   West: reception and waiting room with other patients, including
   pregnant parents with round bellies. A corridor leads to the
   ultrasound room （寶寶影像 on the screen), check-up room, delivery
   room, nursery, a classroom where a teacher teaches holding / feeding /
   nappy-changing with dolls, a washroom for the pregnancy test, a rest
   room and a pharmacy. Medical staff stand at their posts. */
import * as THREE from "three";
import { cyl, mat, put, rbox, sph, torus, type Anchor } from "../shared/kit";
import { buildBaby, type BabyFigure } from "../characters/baby";

const PI = Math.PI;
const hexMats = new Map<string, THREE.MeshStandardMaterial>();
function paint(hex: string): THREE.MeshStandardMaterial {
  let m = hexMats.get(hex);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 }); hexMats.set(hex, m); }
  return m;
}

function textTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 640; c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = bg; g.fillRect(0, 0, 640, 160);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, 628, 148);
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `700 ${Math.min(84, 560 / Math.max(2, text.length))}px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
  g.fillText(text, 320, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function sign(parent: THREE.Object3D, text: string, w: number, at: [number, number, number], ry = 0, bg = "#ffffff", fg = "#2c5f6e"): THREE.Group {
  const board = new THREE.Group(); board.position.set(...at); board.rotation.y = ry; parent.add(board);
  put(board, rbox(w + 0.08, w / 4 + 0.08, 0.045, 0.02), paint("#bcd8de"), { at: [0, 0, -0.012] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshStandardMaterial({ map: textTexture(text, bg, fg), roughness: 0.7 }));
  face.position.z = 0.014; board.add(face);
  return board;
}

/** The ultrasound screen: dark scan with the baby curled inside and a heartbeat trace. */
function ultrasoundScreen(parent: THREE.Object3D, at: [number, number, number], ry: number): void {
  const c = document.createElement("canvas"); c.width = 512; c.height = 384;
  const g = c.getContext("2d")!;
  g.fillStyle = "#10151c"; g.fillRect(0, 0, 512, 384);
  const grad = g.createRadialGradient(256, 180, 30, 256, 180, 220);
  grad.addColorStop(0, "#5a6b7a"); grad.addColorStop(0.7, "#2c3844"); grad.addColorStop(1, "#10151c");
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(256, 30); g.arc(256, 30, 300, 0.35, PI - 0.35); g.closePath(); g.fill();
  // baby: head, curled body, little arm and leg
  g.fillStyle = "#e8eef2";
  g.beginPath(); g.arc(215, 165, 52, 0, PI * 2); g.fill();
  g.beginPath(); g.ellipse(300, 225, 78, 52, 0.5, 0, PI * 2); g.fill();
  g.beginPath(); g.ellipse(255, 255, 34, 16, 0.9, 0, PI * 2); g.fill();
  g.beginPath(); g.ellipse(345, 275, 40, 17, -0.4, 0, PI * 2); g.fill();
  g.fillStyle = "#2c3844";
  g.beginPath(); g.arc(198, 155, 7, 0, PI * 2); g.fill(); // eye
  // heartbeat trace
  g.strokeStyle = "#7ee2a0"; g.lineWidth = 4; g.beginPath();
  for (let x = 20; x < 492; x += 4) {
    const ph = (x % 90) / 90;
    const y = 345 - (ph < 0.12 ? ph * 220 : ph < 0.24 ? 26 - (ph - 0.12) * 260 : ph < 0.36 ? -5 + (ph - 0.24) * 90 : 6);
    if (x === 20) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  g.fillStyle = "#bfe4ff"; g.font = "700 30px sans-serif"; g.textAlign = "left";
  g.fillText("B超 寶寶影像", 24, 44);
  g.fillStyle = "#7ee2a0"; g.fillText("♥ 148", 410, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const board = new THREE.Group(); board.position.set(...at); board.rotation.y = ry; parent.add(board);
  put(board, rbox(1.5, 1.14, 0.07, 0.02), paint("#23262e"), { at: [0, 0, -0.02] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.02),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0x334455, emissiveIntensity: 0.35 }));
  face.position.z = 0.02; board.add(face);
}

/** A newborn with a real face: big lashed eyes, pink cheeks, little
    arms waving and legs kicking out of the blanket, breathing, and
    moods that cycle between sleeping, awake and a short cry. Every
    baby in the hospital (nursery cribs, classroom dolls, the ward
    crib) is this same complete baby, ticked from placesLive. */
const hospitalBabies: BabyFigure[] = [];
let babySeed = 0;
function babyDoll(parent: THREE.Object3D, at: [number, number, number], ry: number, blanket: string, s = 1): BabyFigure {
  const baby = buildBaby({ blanket, seed: ++babySeed });
  baby.group.position.set(...at);
  baby.group.rotation.y = ry;
  baby.group.scale.setScalar(s);
  parent.add(baby.group);
  hospitalBabies.push(baby);
  return baby;
}

export interface HospitalPlace {
  group: THREE.Group; size: [number, number];
  obstacles: [number, number, number, number][];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  /** Show the test result in the washroom: two lines, one line, or none yet. */
  setTestResult: (result: "none" | "positive" | "negative") => void;
  /** The couple's baby appears in the nursery crib after delivery. */
  setBorn: (born: boolean, blanket: string) => void;
  /** Babies breathe, wave, kick and change expression. */
  tick: (t: number) => void;
}

/** In short steps, so that the picture goes on meanwhile. */
export function* buildHospital(): Generator<void, HospitalPlace> {
  const group = new THREE.Group(); group.name = "hospital";
  const obstacles: [number, number, number, number][] = [];
  const people: HospitalPlace["people"] = [];
  const wall = (x: number, z: number, len: number, ry: number, h = 2.2) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    put(g, rbox(len, h, 0.16, 0.03), paint("#eef6f4"), { at: [0, h / 2, 0] });
    put(g, rbox(len, 0.5, 0.18, 0.01), paint("#bcd8de"), { at: [0, 0.25, 0] }); // hygienic skirting band
    put(g, rbox(len, 0.06, 0.22, 0.02), paint("#7fb3c0"), { at: [0, h + 0.02, 0] });
    obstacles.push(ry === 0 ? [x, z, len, 0.26] : [x, z, 0.26, len]);
  };
  const lamp = (x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); group.add(g);
    put(g, cyl(0.012, 0.012, 0.4, 6), paint("#7fb3c0"), { at: [0, 2.15, 0], shadow: false });
    put(g, cyl(0.34, 0.4, 0.07, 18), mat("glowCool", "glow"), { at: [0, 1.93, 0], shadow: false });
  };
  const chair = (x: number, z: number, ry: number, color = "#7fb3c0") => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    put(g, rbox(0.5, 0.08, 0.48, 0.03), paint(color), { at: [0, 0.45, 0] });
    put(g, rbox(0.5, 0.52, 0.07, 0.03), paint(color), { at: [0, 0.74, -0.22] });
    for (const [lx, lz] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]] as const)
      put(g, cyl(0.022, 0.022, 0.45, 8), mat("steel", "metal"), { at: [lx, 0.23, lz] });
    obstacles.push([x, z, 0.56, 0.56]);
    return g;
  };
  const person = (kind: string, x: number, z: number, facing: number, does: string, y = 0, pose: Anchor["pose"] = "stand") => {
    people.push({ kind, at: { name: kind, at: [x, y, z], facing, pose, approach: [x, z] }, does });
  };
  const plant = (x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); group.add(g);
    put(g, cyl(0.2, 0.15, 0.36, 14), paint("#e8a0a8"), { at: [0, 0.18, 0] });
    put(g, sph(0.36, 12, 9), mat("leaf"), { at: [0, 0.85, 0] });
    obstacles.push([x, z, 0.55, 0.55]);
  };

  put(group, rbox(21.2, 0.08, 10.6, 0.02), paint("#e3efec"), { at: [0, -0.04, 0] }); yield;
  put(group, rbox(21.2, 0.02, 1.1, 0.01), paint("#cfe4e8"), { at: [0, 0.01, 0], shadow: false }); yield; // corridor strip
  wall(0, -4.9, 21.2, 0); yield;
  wall(-10.4, 0, 10.6, PI / 2); yield;
  wall(10.4, 0, 10.6, PI / 2); yield;
  wall(-9.5, 4.9, 1.8, 0, 1.05); yield; // front door between them
  wall(-6.28, 4.9, 1.55, 0, 1.05); yield;
  wall(2.45, 4.9, 15.9, 0, 1.05); yield;
  sign(group, "醫院 婦產科", 2.8, [-8, 2.0, -4.72], 0, "#e8f4f6", "#2c5f6e"); yield;
  lamp(-8, -2); lamp(-8, 2); lamp(-3.5, -2.7); lamp(0.5, -2.7); lamp(4.75, -2.7); lamp(8.7, -2.7); yield;
  lamp(-2.5, 2.7); lamp(2, 2.7); lamp(5.25, 2.7); lamp(8.7, 2.7); yield;

  /* partitions: waiting | corridor, corridor walls with door gaps, room dividers */
  wall(-5.5, -2.72, 4.35, PI / 2, 1.95); yield;
  wall(-5.5, 2.72, 4.35, PI / 2, 1.95); yield;
  // north corridor wall z=-0.55, doors at x -3.9..-3.0 / 0..0.9 / 4.3..5.2 / 8.2..9.1
  for (const [x, len] of [[-4.7, 1.6], [-1.5, 3.0], [2.6, 3.4], [6.7, 3.0], [9.75, 1.3]] as const)
    { wall(x, -0.55, len, 0, 1.95); yield; }
  // south corridor wall z=0.55, doors at x -3.4..-2.5 / 1.6..2.5 / 4.8..5.7 / 8.4..9.3
  for (const [x, len] of [[-4.45, 2.1], [-0.45, 4.1], [3.65, 2.3], [7.05, 2.7], [9.85, 1.1]] as const)
    { wall(x, 0.55, len, 0, 1.95); yield; }
  for (const x of [-1.5, 2.5, 7.0]) { wall(x, -2.72, 4.35, PI / 2, 1.95); yield; }
  for (const x of [0.5, 3.5, 7.0]) { wall(x, 2.72, 4.35, PI / 2, 1.95); yield; }
  sign(group, "B超室", 0.9, [-3.45, 1.72, -0.43]); yield;
  sign(group, "產檢室", 0.9, [0.45, 1.72, -0.43]); yield;
  sign(group, "產房", 0.9, [4.75, 1.72, -0.43], 0, "#fdeef0", "#a03a4a"); yield;
  sign(group, "嬰兒房", 0.9, [8.65, 1.72, -0.43], 0, "#fdeef0", "#a03a4a"); yield;
  sign(group, "孕婦教室", 1.1, [-2.95, 1.72, 0.43], PI); yield;
  sign(group, "洗手間", 0.9, [2.05, 1.72, 0.43], PI); yield;
  sign(group, "產後病房", 1.1, [5.25, 1.72, 0.43], PI); yield;
  sign(group, "藥房", 0.9, [8.85, 1.72, 0.43], PI); yield;

  /* ---- waiting room: reception, rows of chairs, other patients ---- */
  const desk = new THREE.Group(); desk.position.set(-8, 0, -4.15); group.add(desk); yield;
  put(desk, rbox(3.2, 0.08, 0.8, 0.02), mat("porcelain", "satin"), { at: [0, 0.98, 0] }); yield;
  put(desk, rbox(3.0, 0.95, 0.65, 0.03), paint("#7fb3c0"), { at: [0, 0.48, 0] }); yield;
  sign(desk, "掛號處", 1.0, [0, 0.62, 0.36]); yield;
  put(desk, rbox(0.55, 0.4, 0.04, 0.01), mat("screenOff", "gloss"), { at: [-0.8, 1.25, -0.15] }); yield;
  put(desk, rbox(0.48, 0.33, 0.02, 0.01), mat("glowCool", "glow"), { at: [-0.8, 1.25, -0.12], shadow: false }); yield;
  obstacles.push([-8, -4.15, 3.35, 0.95]);
  person("nurse", -8, -4.72, 0, "talk");
  sign(group, "寶寶成長圖", 1.3, [-10.28, 1.6, -1.5], PI / 2, "#fdeef0", "#a03a4a"); yield;
  sign(group, "產檢時間表", 1.3, [-10.28, 1.6, 1.2], PI / 2); yield;
  plant(-10, 4.3); plant(-6, -4.35); yield;
  // waiting chairs + patients (two pregnant mothers with bellies, partners beside them)
  const waiting: [number, number, boolean][] = [
    [-9.3, -1.6, true], [-8.55, -1.6, false], [-7.4, -1.6, false],
    [-9.3, 0.6, false], [-8.55, 0.6, true], [-7.4, 0.6, false],
    [-9.3, 2.8, false], [-8.55, 2.8, false],
  ];
  waiting.forEach(([x, z], i) => chair(x, z, PI, i % 2 ? "#a8ccd4" : "#7fb3c0")); yield;
  const seated: [string, number, number, boolean][] = [
    ["patient", -9.3, -1.6, true], ["shopper", -8.55, -1.6, false],
    ["patient", -8.55, 0.6, true], ["shopper", -9.3, 2.8, false],
  ];
  seated.forEach(([kind, x, z, pregnant]) => {
    // hips a little forward of the chair centre: butt on the seat,
    // back clear of the backrest, thighs level, feet on the floor.
    // A pregnant mother's bump is part of her own body (extras.ts),
    // in her top's colour — no separate ball in front of her.
    person(kind, x, z - 0.04, PI, pregnant ? "talk" : "phone", 0.465, "sit");
  }); yield;

  /* ---- ultrasound room: bed, machine, baby screen, doctor ---- */
  const usBed = new THREE.Group(); usBed.position.set(-3.5, 0, -2.9); group.add(usBed); yield;
  put(usBed, rbox(0.95, 0.5, 2.2, 0.05), paint("#bcd8de"), { at: [0, 0.32, 0] }); yield;
  put(usBed, rbox(0.9, 0.16, 2.1, 0.06), mat("porcelain", "fabric"), { at: [0, 0.62, 0] }); yield;
  put(usBed, rbox(0.55, 0.13, 0.4, 0.06), mat("porcelain", "fabric"), { at: [0, 0.72, -0.82] }); yield;
  put(usBed, rbox(0.92, 0.08, 1.1, 0.03), paint("#e8a0a8"), { at: [0, 0.68, 0.45] }); yield; // blanket
  obstacles.push([-3.5, -2.9, 1.1, 2.35]);
  const usMachine = new THREE.Group(); usMachine.position.set(-2.15, 0, -3.6); group.add(usMachine); yield;
  put(usMachine, rbox(0.7, 0.95, 0.6, 0.04), paint("#dfe9ec"), { at: [0, 0.48, 0] }); yield;
  put(usMachine, rbox(0.62, 0.06, 0.45, 0.01), paint("#7fb3c0"), { at: [0, 0.98, 0.05], rot: [0.3, 0, 0] }); yield;
  put(usMachine, cyl(0.035, 0.05, 0.22, 10), paint("#2c5f6e"), { at: [-0.42, 0.85, 0.1], rot: [0, 0, 0.7] }); yield; // probe
  obstacles.push([-2.15, -3.6, 0.85, 0.75]);
  ultrasoundScreen(group, [-1.72, 1.45, -2.9], -PI / 2); yield;
  sign(group, "聽寶寶心跳", 1.1, [-3.5, 1.85, -4.72], 0, "#fdeef0", "#a03a4a"); yield;
  person("doctor", -2.35, -2.55, -PI / 2, "talk");

  /* ---- check-up room: doctor's desk, scale, growth chart ---- */
  const ckDesk = new THREE.Group(); ckDesk.position.set(0.5, 0, -4.0); group.add(ckDesk); yield;
  put(ckDesk, rbox(2.2, 0.08, 0.85, 0.02), mat("oak", "satin"), { at: [0, 0.74, 0] }); yield;
  put(ckDesk, rbox(2.0, 0.7, 0.7, 0.03), paint("#a8ccd4"), { at: [0, 0.37, 0] }); yield;
  put(ckDesk, rbox(0.55, 0.4, 0.04, 0.01), mat("screenOff", "gloss"), { at: [0.55, 1.02, -0.15] }); yield;
  put(ckDesk, rbox(0.48, 0.33, 0.02, 0.01), mat("glowCool", "glow"), { at: [0.55, 1.02, -0.12], shadow: false }); yield;
  put(ckDesk, rbox(0.4, 0.03, 0.3, 0.01), mat("porcelain"), { at: [-0.4, 0.8, 0.05] }); yield; // record book
  obstacles.push([0.5, -4.0, 2.35, 1.0]);
  person("doctor", 0.5, -4.68, 0, "talk");
  chair(0.0, -2.78, PI); chair(1.0, -2.78, PI); yield;
  put(group, rbox(0.45, 0.08, 0.45, 0.02), paint("#dfe9ec"), { at: [1.95, 0.04, -4.35] }); yield; // scale
  put(group, cyl(0.03, 0.03, 1.5, 8), mat("steel", "metal"), { at: [1.95, 0.8, -4.55] }); yield;
  sign(group, "量體重", 0.7, [1.95, 1.7, -4.72]); yield;
  obstacles.push([1.95, -4.4, 0.6, 0.6]);
  const ckBed = new THREE.Group(); ckBed.position.set(-0.95, 0, -2.2); group.add(ckBed); yield;
  put(ckBed, rbox(0.9, 0.5, 2.0, 0.05), paint("#bcd8de"), { at: [0, 0.32, 0] }); yield;
  put(ckBed, rbox(0.85, 0.15, 1.9, 0.06), mat("porcelain", "fabric"), { at: [0, 0.62, 0] }); yield;
  obstacles.push([-0.95, -2.2, 1.05, 2.15]);

  /* ---- delivery room: bed, monitor, crib, doctor + midwife ---- */
  const dlBed = new THREE.Group(); dlBed.position.set(4.75, 0, -3.0); group.add(dlBed); yield;
  put(dlBed, rbox(1.05, 0.55, 2.3, 0.05), paint("#a8ccd4"), { at: [0, 0.35, 0] }); yield;
  put(dlBed, rbox(1.0, 0.17, 2.2, 0.06), mat("porcelain", "fabric"), { at: [0, 0.68, 0] }); yield;
  put(dlBed, rbox(0.6, 0.14, 0.42, 0.06), mat("porcelain", "fabric"), { at: [0, 0.78, -0.88] }); yield;
  put(dlBed, rbox(1.02, 0.09, 1.15, 0.03), paint("#a9cbd9"), { at: [0, 0.74, 0.5] }); yield;
  for (const sd of [-1, 1]) { put(dlBed, torus(0.16, 0.025, 8, 18), mat("steel", "metal"), { at: [sd * 0.62, 0.95, 0.85] }); yield; } // stirrups
  obstacles.push([4.75, -3.0, 1.45, 2.45]);
  const monitor = new THREE.Group(); monitor.position.set(3.35, 0, -4.35); group.add(monitor); yield;
  put(monitor, cyl(0.04, 0.06, 1.15, 10), mat("steel", "metal"), { at: [0, 0.58, 0] }); yield;
  put(monitor, rbox(0.72, 0.55, 0.07, 0.02), paint("#23262e"), { at: [0, 1.45, 0] }); yield;
  put(monitor, rbox(0.64, 0.47, 0.02, 0.01), mat("glowCool", "glow"), { at: [0, 1.45, 0.045], shadow: false }); yield;
  sign(monitor, "胎心監測", 0.62, [0, 1.45, 0.06], 0, "#10151c", "#7ee2a0"); yield;
  obstacles.push([3.35, -4.35, 0.7, 0.5]);
  const dlCrib = new THREE.Group(); dlCrib.position.set(6.35, 0, -4.3); group.add(dlCrib); yield;
  put(dlCrib, rbox(0.85, 0.5, 0.6, 0.04), mat("porcelain", "satin"), { at: [0, 0.55, 0] }); yield;
  put(dlCrib, rbox(0.75, 0.12, 0.5, 0.04), paint("#fdeef0"), { at: [0, 0.82, 0] }); yield;
  for (const [lx, lz] of [[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]] as const)
    { put(dlCrib, cyl(0.03, 0.03, 0.35, 8), mat("steel", "metal"), { at: [lx, 0.18, lz] }); yield; }
  obstacles.push([6.35, -4.3, 1.0, 0.75]);
  put(group, cyl(0.3, 0.38, 0.1, 18), mat("glowWarm", "glow"), { at: [4.75, 2.0, -2.6], shadow: false }); yield; // operating lamp
  sign(group, "產房 加油", 1.2, [4.75, 1.9, -4.72], 0, "#fdeef0", "#a03a4a"); yield;
  person("doctor", 4.75, -1.45, PI, "talk");
  person("nurse", 5.95, -3.0, -PI / 2, "talk");

  /* ---- nursery: cribs with babies, nurse ---- */
  const nurseryBabies: THREE.Group[] = [];
  [7.85, 8.7, 9.55].forEach((x, i) => {
    const crib = new THREE.Group(); crib.position.set(x, 0, -4.25); group.add(crib);
    put(crib, rbox(0.78, 0.48, 0.58, 0.04), mat("porcelain", "satin"), { at: [0, 0.52, 0] });
    put(crib, rbox(0.68, 0.1, 0.48, 0.04), paint(i % 2 ? "#d6ecf7" : "#fdeef0"), { at: [0, 0.78, 0] });
    for (let b = 0; b < 5; b++)
      put(crib, cyl(0.014, 0.014, 0.42, 6), mat("steel", "metal"), { at: [-0.3 + b * 0.15, 0.95, 0.27] });
    put(crib, rbox(0.78, 0.05, 0.05, 0.01), mat("steel", "metal"), { at: [0, 1.17, 0.27] });
    obstacles.push([x, -4.25, 0.92, 0.72]);
    if (i !== 1) nurseryBabies.push(babyDoll(group, [x, 0.82, -4.25], PI / 2, i % 2 ? "#a9cbd9" : "#e8a0a8", 0.92).group);
  }); yield;
  const ownBaby = babyDoll(group, [8.7, 0.82, -4.25], PI / 2, "#e8a0a8", 0.95); yield;
  ownBaby.group.visible = false;
  sign(group, "嬰兒房", 1.1, [8.7, 1.9, -4.72], 0, "#fdeef0", "#a03a4a"); yield;
  person("nurse", 9.7, -3.1, -PI / 2, "talk");
  plant(7.45, -1.15); yield;

  /* ---- classroom: teacher, whiteboard, parent couples with dolls ---- */
  sign(group, "抱寶寶 餵奶 換尿布", 2.2, [-2.5, 1.7, 4.72], PI, "#ffffff", "#2c5f6e"); yield;
  const board = new THREE.Group(); board.position.set(-2.5, 0, 4.55); group.add(board); yield;
  put(board, rbox(2.6, 1.3, 0.06, 0.02), mat("porcelain", "satin"), { at: [0, 1.25, 0] }); yield;
  obstacles.push([-2.5, 4.55, 2.75, 0.35]);
  const teachTable = new THREE.Group(); teachTable.position.set(-2.5, 0, 3.75); group.add(teachTable); yield;
  put(teachTable, rbox(1.7, 0.07, 0.7, 0.02), mat("oak", "satin"), { at: [0, 0.72, 0] }); yield;
  for (const [lx, lz] of [[-0.78, -0.28], [0.78, -0.28], [-0.78, 0.28], [0.78, 0.28]] as const)
    { put(teachTable, cyl(0.03, 0.03, 0.72, 8), mat("walnut", "satin"), { at: [lx, 0.36, lz] }); yield; }
  babyDoll(group, [-2.85, 0.76, 3.75], PI / 2, "#a9cbd9"); yield;
  put(teachTable, cyl(0.05, 0.06, 0.22, 10), paint("#f3d48a"), { at: [0.45, 0.87, 0] }); yield; // milk bottle
  put(teachTable, rbox(0.4, 0.1, 0.32, 0.02), mat("porcelain"), { at: [0.05, 0.81, 0.05] }); yield; // nappies
  obstacles.push([-2.5, 3.75, 1.85, 0.85]);
  person("nurse", -2.5, 4.18, PI, "talk");
  // couple's seats (front row) with a practice doll on the table in front.
  // The table stands clear of the chairs, leaving an aisle in front of
  // each seat: they walk in from the front, turn, and sit down backwards
  // onto the seat — and stand up forwards out of it, never through the
  // chair back.
  chair(-2.95, 1.7, 0, "#e8a0a8"); chair(-2.05, 1.7, 0, "#a9cbd9"); yield;
  const practiceTable = (cx: number) => {
    const t = new THREE.Group(); t.position.set(cx, 0, 2.92); group.add(t);
    put(t, rbox(1.5, 0.07, 0.6, 0.02), mat("oak", "satin"), { at: [0, 0.7, 0] });
    for (const [lx, lz] of [[-0.68, -0.22], [0.68, -0.22], [-0.68, 0.22], [0.68, 0.22]] as const)
      put(t, cyl(0.028, 0.028, 0.7, 8), mat("walnut", "satin"), { at: [lx, 0.35, lz] });
    obstacles.push([cx, 2.92, 1.65, 0.75]);
  };
  practiceTable(-4.25); practiceTable(-2.5); practiceTable(-0.75); yield;
  babyDoll(group, [-2.5, 0.74, 2.92], PI / 2, "#f3d48a"); yield;
  // other parents learning too (a pregnant mother's bump is part of her
  // own body, in her top's colour — see extras.ts)
  const classSeats: [number, number, boolean][] = [
    [-4.6, 1.7, true], [-3.85, 1.7, false], [-1.15, 1.7, true], [-0.4, 1.7, false],
  ];
  classSeats.forEach(([x, z, pregnant]) => {
    chair(x, z, 0, pregnant ? "#e8a0a8" : "#a8ccd4");
    // hips a little forward of the chair centre: butt on the seat,
    // back clear of the backrest, belly clear of the table
    person(pregnant ? "patient" : "shopper", x, z + 0.04, 0, "talk", 0.465, "sit");
  }); yield;
  babyDoll(group, [-4.25, 0.74, 2.92], PI / 2, "#9db59a", 0.9); yield;
  babyDoll(group, [-0.75, 0.74, 2.92], PI / 2, "#b9a8d0", 0.9); yield;

  /* ---- washroom: pregnancy test ---- */
  const sink = new THREE.Group(); sink.position.set(1.35, 0, 4.5); group.add(sink); yield;
  put(sink, rbox(0.85, 0.78, 0.55, 0.03), paint("#bcd8de"), { at: [0, 0.39, 0] }); yield;
  put(sink, cyl(0.24, 0.18, 0.14, 16), mat("porcelain", "gloss"), { at: [0, 0.84, 0] }); yield;
  put(sink, torus(0.08, 0.015, 6, 14, PI), mat("steel", "metal"), { at: [0, 0.95, 0.2] }); yield;
  obstacles.push([1.35, 4.5, 1.0, 0.7]);
  put(group, rbox(0.65, 0.85, 0.04, 0.02), paint("#cfe6ec"), { at: [1.35, 1.5, 4.8] }); yield; // mirror
  put(group, cyl(0.22, 0.17, 0.44, 14), mat("porcelain", "gloss"), { at: [2.75, 0.22, 4.45] }); yield;
  put(group, rbox(0.48, 0.58, 0.18, 0.03), mat("porcelain", "gloss"), { at: [2.75, 0.58, 4.72] }); yield;
  obstacles.push([2.75, 4.5, 0.6, 0.75]);
  sign(group, "驗孕", 0.8, [2.0, 1.85, 4.8], PI, "#fdeef0", "#a03a4a"); yield;
  const testSign = sign(group, "兩條線 懷孕啦", 1.35, [2.0, 1.35, 4.8], PI, "#a03a4a", "#ffffff"); yield;
  testSign.visible = false;
  const testSignNo = sign(group, "一條線 這次沒懷上", 1.5, [2.0, 1.35, 4.8], PI, "#5a6b7a", "#ffffff"); yield;
  testSignNo.visible = false;
  // the test stick on the sink counter; the second line only shows
  // when the test is positive
  const stick = new THREE.Group(); stick.position.set(1.62, 0.8, 4.35); stick.rotation.y = 0.5; group.add(stick); yield;
  put(stick, rbox(0.09, 0.025, 0.34, 0.01), mat("porcelain"), { at: [0, 0, 0] }); yield;
  put(stick, rbox(0.055, 0.01, 0.1, 0.004), paint("#fdeef0"), { at: [0, 0.018, -0.06] }); yield;
  put(stick, rbox(0.012, 0.012, 0.07, 0.003), paint("#c22a44"), { at: [-0.016, 0.022, -0.06] }); yield;
  const stickLine2 = put(stick, rbox(0.012, 0.012, 0.07, 0.003), paint("#c22a44"), { at: [0.016, 0.022, -0.06] }); yield;

  /* ---- postnatal ward: 小鼠 stays one night after delivery,
     小團 keeps her company on the companion sofa-bed, the baby in
     the crib beside her, a nurse doing rounds with meals ---- */
  const wardBed = new THREE.Group(); wardBed.position.set(4.35, 0, 2.35); group.add(wardBed); yield;
  put(wardBed, rbox(1.0, 0.5, 2.25, 0.05), paint("#a8ccd4"), { at: [0, 0.32, 0] }); yield;
  put(wardBed, rbox(0.95, 0.16, 2.15, 0.06), mat("porcelain", "fabric"), { at: [0, 0.62, 0] }); yield;
  put(wardBed, rbox(0.58, 0.14, 0.42, 0.06), mat("porcelain", "fabric"), { at: [0, 0.73, 0.85] }); yield; // pillow (head end)
  put(wardBed, rbox(0.97, 0.09, 1.25, 0.03), paint("#f3c9d4"), { at: [0, 0.69, -0.42] }); yield; // pink blanket
  put(wardBed, rbox(1.0, 0.55, 0.07, 0.03), paint("#7fb3c0"), { at: [0, 0.62, 1.14] }); yield; // headboard
  for (const sd of [-1, 1]) { put(wardBed, rbox(0.05, 0.05, 1.1, 0.02), mat("steel", "metal"), { at: [sd * 0.52, 0.88, -0.2] }); yield; } // side rails
  obstacles.push([4.35, 2.35, 1.2, 2.45]);
  // bedside cabinet with flowers, water cup and the meal tray
  const cabinet = new THREE.Group(); cabinet.position.set(3.85, 0, 1.05); group.add(cabinet); yield;
  put(cabinet, rbox(0.5, 0.72, 0.45, 0.03), paint("#dfe9ec"), { at: [0, 0.36, 0] }); yield;
  put(cabinet, cyl(0.07, 0.05, 0.16, 12), paint("#e8a0a8"), { at: [-0.12, 0.8, 0] }); yield; // vase
  put(cabinet, sph(0.09, 10, 8), paint("#f2a8bc"), { at: [-0.12, 0.95, 0] }); yield;
  put(cabinet, sph(0.07, 10, 8), paint("#f6c9d4"), { at: [-0.05, 0.9, 0.07] }); yield;
  put(cabinet, cyl(0.045, 0.04, 0.1, 12), mat("porcelain", "gloss"), { at: [0.13, 0.77, 0.08] }); yield; // cup
  obstacles.push([3.85, 1.05, 0.62, 0.57]);
  const tray = new THREE.Group(); tray.position.set(4.35, 0.82, 2.95); group.add(tray); yield;
  put(tray, rbox(0.7, 0.035, 0.45, 0.015), paint("#f6ead6"), { at: [0, 0, 0] }); yield;
  put(tray, cyl(0.11, 0.08, 0.07, 14), mat("porcelain", "gloss"), { at: [-0.16, 0.05, 0] }); yield; // soup bowl
  put(tray, sph(0.09, 12, 8), paint("#f3d48a"), { at: [0.15, 0.045, 0.02], scale: [1, 0.55, 1] }); yield; // congee / egg
  sign(group, "母嬰同室 住院一晚", 1.7, [5.25, 1.8, 4.8], PI, "#fdeef0", "#a03a4a"); yield;
  // the baby's crib beside the bed, same complete baby inside
  const wardCrib = new THREE.Group(); wardCrib.position.set(5.75, 0, 1.75); group.add(wardCrib); yield;
  put(wardCrib, rbox(0.78, 0.48, 0.62, 0.04), mat("porcelain", "satin"), { at: [0, 0.52, 0] }); yield;
  put(wardCrib, rbox(0.68, 0.1, 0.52, 0.04), paint("#fdeef0"), { at: [0, 0.78, 0] }); yield;
  for (let b = 0; b < 5; b++)
    { put(wardCrib, cyl(0.014, 0.014, 0.42, 6), mat("steel", "metal"), { at: [-0.3 + b * 0.15, 0.95, 0.29] }); yield; }
  put(wardCrib, rbox(0.78, 0.05, 0.05, 0.01), mat("steel", "metal"), { at: [0, 1.17, 0.29] }); yield;
  for (const [lx, lz] of [[-0.32, -0.24], [0.32, -0.24], [-0.32, 0.24], [0.32, 0.24]] as const)
    { put(wardCrib, cyl(0.028, 0.028, 0.3, 8), mat("steel", "metal"), { at: [lx, 0.15, lz] }); yield; }
  obstacles.push([5.75, 1.75, 0.92, 0.76]);
  const wardBaby = babyDoll(group, [5.75, 0.82, 1.75], PI / 2, "#e8a0a8", 0.95); yield;
  wardBaby.group.visible = false;
  wardBaby.setMood("sleep"); yield;
  // companion sofa-bed where 小團 stays the night
  const sofa = new THREE.Group(); sofa.position.set(5.6, 0, 4.25); sofa.rotation.y = PI; group.add(sofa); yield;
  put(sofa, rbox(2.0, 0.42, 0.85, 0.09), paint("#a8ccd4"), { at: [0, 0.32, 0] }); yield;
  put(sofa, rbox(2.0, 0.55, 0.22, 0.08), paint("#a8ccd4"), { at: [0, 0.62, -0.34] }); yield;
  for (const sd of [-1, 1]) { put(sofa, rbox(0.24, 0.3, 0.85, 0.08), paint("#7fb3c0"), { at: [sd * 1.0, 0.58, 0] }); yield; }
  put(sofa, rbox(0.5, 0.12, 0.34, 0.05), paint("#fdf6ec"), { at: [-0.65, 0.58, 0.05] }); yield; // his pillow
  put(sofa, rbox(1.15, 0.07, 0.8, 0.03), paint("#bcd2e4"), { at: [0.35, 0.55, 0] }); yield; // his blanket
  obstacles.push([5.6, 4.25, 2.3, 1.05]);
  chair(6.55, 2.85, -2.2, "#e8a0a8"); yield;
  person("nurse", 6.6, 1.15, -PI / 2, "talk"); // rounds: checks mother and baby, brings meals
  plant(3.85, 4.45); yield;
  const pharm = new THREE.Group(); pharm.position.set(8.7, 0, 3.6); group.add(pharm); yield;
  put(pharm, rbox(2.6, 0.08, 0.75, 0.02), mat("porcelain", "satin"), { at: [0, 0.95, 0] }); yield;
  put(pharm, rbox(2.45, 0.92, 0.6, 0.03), paint("#7fb3c0"), { at: [0, 0.46, 0] }); yield;
  sign(pharm, "藥房", 0.85, [0, 0.6, -0.34], PI); yield;
  obstacles.push([8.7, 3.6, 2.75, 0.9]);
  for (let r = 0; r < 3; r++) {
    put(group, rbox(2.8, 0.05, 0.4, 0.01), mat("oak", "satin"), { at: [8.7, 0.7 + r * 0.5, 4.62] });
    for (let i = 0; i < 7; i++)
      put(group, rbox(0.2, 0.3, 0.24, 0.01), paint(["#e8a0a8", "#a9cbd9", "#f3d48a", "#9db59a"][i % 4] ?? "#e8a0a8"),
        { at: [7.55 + i * 0.38, 0.88 + r * 0.5, 4.62] });
    yield;
  }
  obstacles.push([8.7, 4.62, 2.95, 0.55]);
  person("cashier", 8.7, 4.15, PI, "talk");

  return {
    group, size: [21.2, 10.6], obstacles, spots: {}, people,
    setTestResult: (result) => {
      testSign.visible = result === "positive";
      testSignNo.visible = result === "negative";
      stick.visible = result !== "none";
      stickLine2.visible = result === "positive";
    },
    setBorn: (born, blanket) => {
      ownBaby.group.visible = born;
      ownBaby.setBlanket(blanket);
      wardBaby.group.visible = born;
      wardBaby.setBlanket(blanket);
    },
    tick: (t) => { for (const b of hospitalBabies) b.tick(t); },
  };
}
