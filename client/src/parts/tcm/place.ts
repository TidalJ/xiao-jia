/* 中醫院 — its own building, not a corner of the clinic.
   Left back: 中醫診室 (陳醫師 seated at the desk, pulse pillow on it).
   Left front: 候診區 (patients wait, 護士阿玲 calls their names, 叫號牌 shows who is next).
   Right: 抓藥部 (herb cabinet, counter, brass scale; the patient waits with the
   prescription while 藥師小青 grabs, weighs and wraps the herbs, then pays).
   Origin = centre of the floor, entrance towards +Z. The whole visit runs as
   one loop: call name -> walk in -> pulse -> prescription -> wait -> dispense
   -> pay -> leave, then the next patient is called. */
import * as THREE from "three";
import { stays } from "../../clearing";
import { TCM_PATIENTS } from "../../tcm";
import { buildExtra, sewExtra, type ExtraKind } from "../characters/extras";
import type { PersonAction, PersonCharacter, PersonPose } from "../characters/types";
import { cyl, mat, put, rbox, sph, type ColorName } from "../shared/kit";

type V2 = [number, number];
const PI = Math.PI;

/* ---------------- signs and name plates (canvas, written Chinese) ---------------- */
function textTexture(lines: string[], opts: { w?: number; h?: number; bg?: string; fg?: string; accent?: string } = {}): THREE.CanvasTexture {
  const w = opts.w ?? 512, h = opts.h ?? 192;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = opts.bg ?? "#fff8ec"; g.fillRect(0, 0, w, h);
  g.strokeStyle = opts.accent ?? "#61805a"; g.lineWidth = Math.max(4, h * 0.035);
  g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
  g.fillStyle = opts.fg ?? "#433b31"; g.textAlign = "center"; g.textBaseline = "middle";
  const size = Math.min(h * 0.52, (w * 0.88) / Math.max(...lines.map((l) => l.length)) * 1.55);
  g.font = `700 ${size}px "PingFang TC","PingFang SC","Microsoft JhengHei","Noto Sans TC",sans-serif`;
  lines.forEach((line, i) => g.fillText(line, w / 2, h * ((i + 0.5) / lines.length)));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function sign(parent: THREE.Object3D, text: string, w: number, h: number, at: [number, number, number], ry = 0, opts: { bg?: string; fg?: string; accent?: string } = {}): void {
  const board = new THREE.Group(); board.position.set(...at); board.rotation.y = ry; parent.add(board);
  put(board, rbox(w + 0.08, h + 0.08, 0.045, 0.02), mat("walnut", "satin"), { at: [0, 0, -0.012] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: textTexture([text], opts), roughness: 0.7 }));
  face.position.z = 0.014; board.add(face);
}
function namePlate(name: string, color: string): THREE.Sprite {
  const tex = textTexture([name], { w: 320, h: 96, bg: "#fffdf8", fg: "#433b31", accent: color });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(0.92, 0.276, 1); sp.position.y = 1.58;
  return sp;
}

/* ---------------- small furniture ---------------- */
function chair(parent: THREE.Object3D, x: number, z: number, ry: number, color: ColorName): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(0.48, 0.07, 0.46, 0.03), mat(color, "fabric"), { at: [0, 0.4, 0] });
  put(g, rbox(0.48, 0.52, 0.07, 0.03), mat(color, "fabric"), { at: [0, 0.68, -0.22], rot: [-0.08, 0, 0] });
  for (const [lx, lz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]] as const)
    put(g, cyl(0.022, 0.022, 0.4, 8), mat("walnut", "satin"), { at: [lx, 0.2, lz] });
}
function plant(parent: THREE.Object3D, x: number, z: number, s = 1): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  put(g, cyl(0.17, 0.13, 0.3, 14), mat("terracotta", "satin"), { at: [0, 0.15, 0] });
  put(g, cyl(0.025, 0.035, 0.42, 8), mat("soil"), { at: [0, 0.48, 0] });
  for (const [lx, ly, lz, r] of [[0, 0.82, 0, 0.27], [-0.18, 0.68, 0.06, 0.19], [0.18, 0.7, -0.05, 0.2], [0.02, 0.98, 0.08, 0.18]] as const)
    put(g, sph(r, 12, 9), mat("leaf"), { at: [lx, ly, lz] });
}
function lamp(parent: THREE.Object3D, x: number, z: number): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  put(g, cyl(0.012, 0.012, 0.55, 6), mat("charcoal"), { at: [0, 2.05, 0], shadow: false });
  put(g, cyl(0.09, 0.24, 0.18, 16, true), mat("pine", "satin"), { at: [0, 1.74, 0] });
  put(g, sph(0.085, 12, 9), mat("glowWarm", "glow"), { at: [0, 1.66, 0], shadow: false });
}
function wall(parent: THREE.Object3D, x: number, z: number, len: number, ry: number, h: number, color: ColorName = "cream"): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
  put(g, rbox(len, h, 0.18, 0.03), mat(color, "satin"), { at: [0, h / 2, 0] });
  put(g, rbox(len, 0.07, 0.24, 0.02), mat("oak", "satin"), { at: [0, h + 0.02, 0] });
  put(g, rbox(len, 0.12, 0.22, 0.015), mat("oak", "satin"), { at: [0, 0.06, 0] });
}

/* ---------------- the people and the visit loop ---------------- */
interface CastDef { kind: ExtraKind; seed: number; name: string; color: string }
const CAST: CastDef[] = [
  { kind: "doctor", seed: 21, name: "陳醫師", color: "#61805a" },
  { kind: "nurse", seed: 22, name: "護士阿玲", color: "#c9859b" },
  { kind: "nurse", seed: 23, name: "藥師小青", color: "#a9743f" },
  ...TCM_PATIENTS.slice(0, 4).map((pt, i): CastDef => ({ kind: "patient", seed: 31 + i, name: pt.name, color: "#766b5c" })),
];
/** Waiting chairs for the four patients (they face the 叫號牌 / 診室門, -Z). */
const WAIT_SEATS: V2[] = [[-6.6, 2.2], [-5.4, 2.2], [-4.2, 2.2], [-6.6, 3.7]];
const DOCTOR_SEAT: V2 = [-4.4, -3.12];
const PATIENT_SEAT: V2 = [-4.4, -2.08];
const NURSE_AT: V2 = [-1.78, 0.92];
const BENCH_SEAT: V2 = [3.7, 0.75];
const COUNTER_FRONT: V2 = [4.35, -1.62];
const CYCLE = 48;

interface Actor {
  p: PersonCharacter; plate: THREE.Sprite;
  pose: PersonPose | ""; action: PersonAction | null | ""; heading: number;
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const k = clamp01(v); return k * k * (3 - 2 * k); };
/** Position along a waypoint path at progress k (0..1), with heading. */
function along(path: V2[], k: number): { x: number; z: number; heading: number } {
  const segs = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i]![0], q[1] - path[i]![1]));
  const total = segs.reduce((a, b) => a + b, 0) || 1;
  let left = ease(k) * total;
  for (let i = 0; i < segs.length; i++) {
    const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!;
    if (left <= segs[i]! || i === segs.length - 1) {
      const u = segs[i] ? clamp01(left / segs[i]!) : 1;
      return { x: ax + (bx - ax) * u, z: az + (bz - az) * u, heading: Math.atan2(bx - ax, bz - az) };
    }
    left -= segs[i]!;
  }
  const last = path[path.length - 1]!;
  return { x: last[0], z: last[1], heading: 0 };
}

export interface TcmPlace {
  group: THREE.Group; size: [number, number];
  obstacles: [number, number, number, number][];
  spots: Record<string, never>; people: never[];
  update(t: number, night: boolean): void;
  life: {
    begin(step: string | null): void;
    people(dress: (root: THREE.Object3D) => void): boolean;
    peopleTaps: { id: string; at: () => [number, number, number] | null }[];
    taps: { label: string; line: string; step?: string; box: [number, number, number, number, number, number] }[];
    pokes: (() => void)[];
  };
}

/** In short steps, so that the picture goes on meanwhile. */
export function* buildPlace(): Generator<void, TcmPlace> {
  const group = new THREE.Group(); group.name = "tcm-hospital";
  const obstacles: [number, number, number, number][] = [];
  const solid = (x: number, z: number, w: number, d: number) => obstacles.push([x, z, w, d]);

  /* ---- floor: one slab, a tint per room ---- */
  put(group, rbox(16.7, 0.18, 11.7, 0.06), mat("sand"), { at: [0, -0.1, 0] }); yield;
  const tint = (x: number, z: number, w: number, d: number, color: ColorName) =>
    put(group, rbox(w, 0.02, d, 0.01), mat(color, "satin"), { at: [x, 0.005, z], shadow: false });
  tint(-4, -2.75, 7.9, 5.4, "sage"); yield;      // 診室
  tint(-4, 2.75, 7.9, 5.4, "linen"); yield;      // 候診區
  tint(4, 0, 7.9, 10.9, "butter"); yield;        // 抓藥部 + 取藥等候
  put(group, rbox(1.7, 0.03, 0.9, 0.03), mat("pine", "fabric"), { at: [-3.9, 0.02, 5.0], shadow: false }); yield;

  /* ---- outer walls (entrance gap in the front, -3.9) ---- */
  wall(group, 0, -5.59, 16.4, 0, 2.2); solid(0, -5.59, 16.4, 0.2);
  wall(group, -8.09, 0, 11.4, PI / 2, 2.2); solid(-8.09, 0, 0.2, 11.4);
  wall(group, 8.09, 0, 11.4, PI / 2, 2.2); solid(8.09, 0, 0.2, 11.4);
  wall(group, -6.35, 5.59, 3.5, 0, 1.05); solid(-6.35, 5.59, 3.5, 0.2);
  wall(group, 2.45, 5.59, 11.3, 0, 1.05); solid(2.45, 5.59, 11.3, 0.2);
  for (const px of [-4.68, -3.12]) { put(group, cyl(0.09, 0.09, 2.05, 12), mat("walnut", "satin"), { at: [px, 1.02, 5.59] }); yield; }
  sign(group, "中醫院", 2.3, 0.62, [-3.9, 1.78, 5.62], 0, { bg: "#41603b", fg: "#fff8ec", accent: "#d6a757" }); yield;
  put(group, rbox(3.1, 0.09, 0.7, 0.03), mat("pine", "satin"), { at: [-3.9, 2.18, 5.55] }); yield;

  /* ---- interior walls: 診室 | 候診區 (door -2.3..-1.2), left | 抓藥部 (door z 2.1..3.2) ---- */
  wall(group, -5.15, 0, 5.7, 0, 1.9, "linen"); solid(-5.15, 0, 5.7, 0.2);
  wall(group, -0.6, 0, 1.2, 0, 1.9, "linen"); solid(-0.6, 0, 1.2, 0.2);
  wall(group, 0, -1.7, 7.6, PI / 2, 1.9, "linen"); solid(0, -1.7, 0.2, 7.6);
  wall(group, 0, 4.35, 2.3, PI / 2, 1.9, "linen"); solid(0, 4.35, 0.2, 2.3);
  sign(group, "中醫診室", 1.5, 0.42, [-1.75, 1.62, 0.12], 0, { bg: "#e5ede0", accent: "#61805a" }); yield;
  sign(group, "候診區", 1.5, 0.42, [-6.9, 1.62, 0.12], 0, { bg: "#f9e7e0", accent: "#b34f38" }); yield;
  sign(group, "抓藥部", 1.7, 0.46, [4.1, 2.02, -5.42], 0, { bg: "#f3eee5", accent: "#a9743f" }); yield;
  sign(group, "取藥 · 付錢", 1.6, 0.4, [5.9, 1.5, -2.38], 0, { bg: "#fff8ec", accent: "#b34f38" }); yield;

  /* ---- 叫號牌 (dynamic) on the 候診區 wall ---- */
  const boardCanvas = document.createElement("canvas"); boardCanvas.width = 640; boardCanvas.height = 360;
  const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Group(); board.position.set(-5.15, 1.32, 0.13); group.add(board); yield;
  put(board, rbox(2.05, 1.2, 0.06, 0.02), mat("charcoal", "satin"), { at: [0, 0, -0.02] }); yield;
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.55, emissive: 0xffffff, emissiveMap: boardTex, emissiveIntensity: 0.32 })); yield;
  boardFace.position.z = 0.015; board.add(boardFace); yield;
  let boardKey = "";
  const drawBoard = (nowName: string, waiting: string[], phaseText: string) => {
    const key = `${nowName}|${waiting.join(",")}|${phaseText}`;
    if (key === boardKey) return; boardKey = key;
    const g = boardCanvas.getContext("2d")!;
    g.fillStyle = "#2e3a2e"; g.fillRect(0, 0, 640, 360);
    g.textAlign = "center"; g.fillStyle = "#ffd9a0";
    g.font = `700 44px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
    g.fillText("中醫院叫號", 320, 58);
    g.fillStyle = "#fff8ec"; g.font = `700 76px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
    g.fillText(`請 ${nowName} 進診室`, 320, 152);
    g.fillStyle = "#b9d3ae"; g.font = `500 40px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
    g.fillText(phaseText, 320, 228);
    g.fillStyle = "#e5ede0"; g.font = `500 38px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
    g.fillText(waiting.length ? `候診：${waiting.join("、")}` : "候診：—", 320, 304);
    boardTex.needsUpdate = true;
  };

  /* ---- 中醫診室: desk, pulse pillow, chairs, shelf, banner, treatment bed ---- */
  const desk = new THREE.Group(); desk.position.set(-4.4, 0, -2.6); group.add(desk); yield;
  put(desk, rbox(1.8, 0.07, 0.72, 0.02), mat("walnut", "satin"), { at: [0, 0.66, 0] }); yield;
  put(desk, rbox(1.66, 0.6, 0.6, 0.02), mat("honey", "satin"), { at: [0, 0.32, 0] }); yield;
  put(desk, rbox(0.34, 0.09, 0.2, 0.04), mat("rose", "fabric"), { at: [-0.04, 0.74, 0.08] }); yield; // 脈枕, under the patient's wrist
  put(desk, rbox(0.42, 0.015, 0.3, 0.005), mat("porcelain"), { at: [0.42, 0.705, 0.05], rot: [0, 0.15, 0] }); yield; // 藥方紙
  put(desk, cyl(0.012, 0.012, 0.24, 6), mat("charcoal"), { at: [0.55, 0.72, -0.08], rot: [PI / 2, 0, 0.5] }); yield; // 毛筆
  put(desk, cyl(0.07, 0.085, 0.11, 14), mat("pine", "gloss"), { at: [-0.68, 0.75, -0.12] }); yield; // 茶壺
  put(desk, cyl(0.04, 0.03, 0.05, 12), mat("porcelain", "gloss"), { at: [-0.48, 0.725, 0.16] }); yield;
  solid(-4.4, -2.6, 1.85, 0.78);
  chair(group, DOCTOR_SEAT[0], DOCTOR_SEAT[1], 0, "pine"); yield;
  chair(group, PATIENT_SEAT[0], PATIENT_SEAT[1], PI, "apricot"); yield;
  chair(group, -5.95, -2.0, PI, "sage"); yield; // 陪診椅
  sign(group, "妙手回春", 1.9, 0.5, [-4.4, 1.72, -5.44], 0, { bg: "#b34f38", fg: "#fff3d6", accent: "#d6a757" }); yield;
  const shelf = new THREE.Group(); shelf.position.set(-7.55, 0, -4.3); shelf.rotation.y = PI / 2; group.add(shelf); yield;
  put(shelf, rbox(2.2, 1.7, 0.34, 0.02), mat("walnut", "satin"), { at: [0, 0.85, 0] }); yield;
  const bookColors: ColorName[] = ["denim", "cream", "rose", "sage", "butter", "lilac", "terracotta"];
  for (let r = 0; r < 3; r++) {
    put(shelf, rbox(2.02, 0.045, 0.3, 0.01), mat("oak", "satin"), { at: [0, 0.42 + r * 0.48, 0.03] });
    let bx = -0.92;
    for (let i = 0; i < 9; i++) {
      const bw = 0.05 + ((i * 7 + r * 3) % 4) * 0.018;
      put(shelf, rbox(bw, 0.34, 0.2, 0.008), mat(bookColors[(i + r * 2) % bookColors.length]!, "satin"), { at: [bx + bw / 2, 0.62 + r * 0.48, 0.05] });
      bx += bw + 0.035;
    }
    yield;
  }
  solid(-7.55, -4.3, 0.45, 2.3);
  const bed = new THREE.Group(); bed.position.set(-7.25, 0, -1.35); group.add(bed); yield;
  put(bed, rbox(0.78, 0.16, 2.1, 0.05), mat("sky", "fabric"), { at: [0, 0.42, 0] }); yield;
  put(bed, rbox(0.7, 0.34, 1.95, 0.03), mat("oak", "satin"), { at: [0, 0.18, 0] }); yield;
  put(bed, rbox(0.52, 0.11, 0.34, 0.05), mat("cream", "fabric"), { at: [0, 0.55, -0.78] }); yield;
  solid(-7.25, -1.35, 0.85, 2.15);
  sign(group, "拔罐 · 刮痧 · 針灸", 1.7, 0.4, [-7.92, 1.5, -1.35], PI / 2, { bg: "#e5ede0", accent: "#61805a" }); yield;
  plant(group, -7.45, -5.0); plant(group, -0.75, -5.0, 0.85); yield;
  lamp(group, -4.4, -2.6); yield;

  /* ---- 候診區: waiting chairs, nurse station, water, clock ---- */
  WAIT_SEATS.forEach(([x, z], i) => chair(group, x, z, PI, (["sage", "apricot", "sky", "rose"] as ColorName[])[i]!)); yield;
  chair(group, -3.0, 2.2, PI, "butter"); chair(group, -4.2, 3.7, PI, "lilac"); chair(group, -3.0, 3.7, PI, "sage"); yield;
  solid(-4.8, 2.2, 4.4, 0.55); solid(-4.8, 3.7, 4.4, 0.55);
  const station = new THREE.Group(); station.position.set(-0.62, 0, 0.95); group.add(station); yield;
  put(station, rbox(0.62, 0.07, 1.7, 0.02), mat("oak", "satin"), { at: [0, 0.8, 0] }); yield;
  put(station, rbox(0.54, 0.76, 1.58, 0.02), mat("pine", "satin"), { at: [0, 0.4, 0] }); yield;
  put(station, rbox(0.34, 0.26, 0.03, 0.01), mat("screenOff", "gloss"), { at: [0, 1.02, -0.35], rot: [0, -PI / 2.6, 0] }); yield;
  put(station, rbox(0.3, 0.02, 0.22, 0.005), mat("porcelain"), { at: [-0.05, 0.85, 0.4], rot: [0, 0.2, 0] }); yield; // 登記表
  solid(-0.62, 0.95, 0.7, 1.8);
  sign(group, "護士站 · 叫號", 1.35, 0.38, [-0.14, 1.55, 0.95], -PI / 2, { bg: "#f9e7e0", accent: "#c9859b" }); yield;
  const cooler = new THREE.Group(); cooler.position.set(-7.55, 0, 4.85); group.add(cooler); yield;
  put(cooler, rbox(0.42, 0.95, 0.42, 0.04), mat("porcelain", "satin"), { at: [0, 0.48, 0] }); yield;
  put(cooler, cyl(0.14, 0.16, 0.34, 14), mat("glass", "glass"), { at: [0, 1.12, 0] }); yield;
  solid(-7.55, 4.85, 0.5, 0.5);
  plant(group, -7.5, 0.65); plant(group, -0.7, 5.0, 0.9); yield;
  lamp(group, -4.6, 2.9); lamp(group, -1.6, 1.2); yield;

  /* ---- 抓藥部: herb cabinet, counter, scale, packets, register ---- */
  const cab = new THREE.Group(); cab.position.set(4.1, 0, -5.18); group.add(cab); yield;
  put(cab, rbox(5.9, 2.0, 0.46, 0.02), mat("walnut", "satin"), { at: [0, 1.0, 0] }); yield;
  for (let r = 0; r < 6; r++) { for (let c = 0; c < 11; c++) {
    const x = -2.62 + c * 0.525, y = 0.3 + r * 0.31;
    put(cab, rbox(0.46, 0.25, 0.03, 0.008), mat((r + c) % 2 ? "honey" : "oak", "satin"), { at: [x, y, 0.245] });
    put(cab, rbox(0.13, 0.07, 0.012, 0.004), mat("cream"), { at: [x, y + 0.035, 0.265] });
    put(cab, rbox(0.06, 0.022, 0.025, 0.006), mat("brass", "metal"), { at: [x, y - 0.065, 0.27] });
  } yield; }
  solid(4.1, -5.18, 6.0, 0.55);
  const counter = new THREE.Group(); counter.position.set(4.1, 0, -2.42); group.add(counter); yield;
  put(counter, rbox(6.3, 0.08, 0.68, 0.02), mat("oak", "satin"), { at: [0, 0.84, 0] }); yield;
  put(counter, rbox(6.1, 0.78, 0.56, 0.02), mat("honey", "satin"), { at: [0, 0.41, 0] }); yield;
  // brass scale
  const scale = new THREE.Group(); scale.position.set(-1.5, 0.88, 0); counter.add(scale); yield;
  put(scale, rbox(0.05, 0.46, 0.05, 0.01), mat("brass", "metal"), { at: [0, 0.23, 0] }); yield;
  const beam = new THREE.Group(); beam.name = "mv-scale-beam"; beam.position.set(0, 0.47, 0); scale.add(beam); yield;
  put(beam, rbox(0.72, 0.025, 0.025, 0.008), mat("brass", "metal"), { at: [0, 0, 0] }); yield;
  for (const dx of [-0.33, 0.33]) {
    put(beam, cyl(0.006, 0.006, 0.16, 5), mat("brass", "metal"), { at: [dx, -0.08, 0] });
    put(beam, rbox(0.27, 0.03, 0.27, 0.01), mat("brass", "metal"), { at: [dx, -0.17, 0] });
    yield;
  }
  const piles: [number, ColorName, number][] = [[-0.55, "leaf", 0.17], [-0.15, "terracotta", 0.13], [0.22, "butter", 0.2], [0.62, "rose", 0.11]];
  for (const [x, color, r] of piles) { put(counter, rbox(r * 2, 0.08, r * 2, r * 0.8), mat(color), { at: [x, 0.92, 0.08] }); yield; }
  const papers: ColorName[] = ["butter", "cream", "terracotta", "sage", "lilac"];
  papers.forEach((color, i) => put(counter, rbox(0.26, 0.1, 0.32, 0.02), mat(color, "satin"), { at: [1.35, 0.93 + i * 0.105, -0.08], rot: [0, i % 2 ? 0.12 : -0.08, 0] })); yield;
  for (let i = 0; i < 4; i++) { put(counter, rbox(0.12, 0.14, 0.12, 0.04), mat("glass", "glass"), { at: [-2.35 + i * 0.18, 0.95, -0.16] }); yield; } // 拔罐罐
  const register = new THREE.Group(); register.position.set(2.45, 0.88, 0); counter.add(register); yield;
  put(register, rbox(0.44, 0.3, 0.4, 0.03), mat("charcoal", "satin"), { at: [0, 0.15, 0] }); yield;
  put(register, rbox(0.34, 0.2, 0.03, 0.01), mat("glowCool", "glow"), { at: [0, 0.42, 0.08], rot: [-0.25, 0, 0] }); yield;
  solid(4.1, -2.42, 6.4, 0.75);
  // the finished packet + coins, shown at the paying moment
  const packetMat = new THREE.MeshStandardMaterial({ color: "#d9a441", roughness: 0.6 }); yield;
  const packet = new THREE.Group(); packet.name = "mv-packet"; packet.position.set(4.35, 0.88, -2.3); group.add(packet); yield;
  const packetMesh = new THREE.Mesh(rbox(0.34, 0.16, 0.42, 0.03), packetMat); packetMesh.position.y = 0.08; packetMesh.castShadow = true; packet.add(packetMesh); yield;
  put(packet, rbox(0.36, 0.03, 0.05, 0.01), mat("terracotta"), { at: [0, 0.17, 0] }); yield;
  packet.visible = false;
  const coins = new THREE.Group(); coins.name = "mv-coins"; coins.position.set(4.85, 0.92, -2.25); group.add(coins); yield;
  for (let i = 0; i < 5; i++) { put(coins, cyl(0.045, 0.045, 0.012, 14), mat("brass", "metal"), { at: [(i % 3) * 0.07 - 0.07, Math.floor(i / 3) * 0.02, (i % 2) * 0.06] }); yield; }
  coins.visible = false;
  // benches where the patient waits with the prescription
  for (const bx of [2.6, 4.9]) {
    const bench = new THREE.Group(); bench.position.set(bx, 0, 0.78); group.add(bench);
    put(bench, rbox(1.9, 0.09, 0.48, 0.03), mat("oak", "satin"), { at: [0, 0.4, 0] });
    put(bench, rbox(1.9, 0.4, 0.07, 0.03), mat("oak", "satin"), { at: [0, 0.62, 0.24], rot: [0.08, 0, 0] });
    for (const lx of [-0.82, 0.82]) put(bench, rbox(0.09, 0.4, 0.42, 0.02), mat("walnut", "satin"), { at: [lx, 0.2, 0] });
    solid(bx, 0.78, 1.95, 0.55);
    yield;
  }
  sign(group, "拿藥方在此等候", 1.8, 0.42, [3.75, 1.55, 1.6], PI, { bg: "#f3eee5", accent: "#61805a" }); yield;
  plant(group, 7.55, 4.9); plant(group, 0.75, -4.95, 0.9); plant(group, 7.55, -1.2, 0.85); yield;
  lamp(group, 4.1, -3.9); lamp(group, 4.1, 1.6); lamp(group, 6.6, 3.6); yield;

  /* ---- nurse call bubble ---- */
  const bubbleCanvas = document.createElement("canvas"); bubbleCanvas.width = 640; bubbleCanvas.height = 176;
  const bubbleTex = new THREE.CanvasTexture(bubbleCanvas); bubbleTex.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthWrite: false })); yield;
  bubble.scale.set(2.5, 0.69, 1); bubble.position.set(NURSE_AT[0], 2.05, NURSE_AT[1]); bubble.visible = false; group.add(bubble); yield;
  let bubbleKey = "";
  const drawBubble = (name: string) => {
    if (name === bubbleKey) return; bubbleKey = name;
    const g = bubbleCanvas.getContext("2d")!;
    g.clearRect(0, 0, 640, 176);
    g.fillStyle = "#fffdf8"; g.strokeStyle = "#c9859b"; g.lineWidth = 7;
    g.beginPath(); g.roundRect(8, 8, 624, 132, 42); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(290, 138); g.lineTo(320, 172); g.lineTo(350, 138); g.closePath(); g.fill();
    g.fillStyle = "#433b31"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `700 56px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
    g.fillText(`請「${name}」進中醫診室`, 320, 76);
    bubbleTex.needsUpdate = true;
  };

  /* ---- actors, built one by one behind the cover ---- */
  const actors: (Actor | null)[] = CAST.map(() => null); yield;
  let built = 0;
  let sewing: Generator<void, void> | null = null;
  const people = (dress: (root: THREE.Object3D) => void): boolean => {
    if (built >= CAST.length) return true;
    const def = CAST[built]!;
    sewing ??= sewExtra(def.kind, { seed: def.seed });
    if (!sewing.next().done) return false;
    sewing = null;
    const p = buildExtra(def.kind, { seed: def.seed });
    const plate = namePlate(def.name, def.color);
    p.root.add(plate);
    stays(p.root); dress(p.root);
    group.add(p.root);
    actors[built] = { p, plate, pose: "", action: "", heading: 0 };
    built++;
    return built >= CAST.length;
  };

  let lastT = 0;
  /* While 小團 is the patient (把脈診室 step), he sits in the patient chair
     facing 陳醫師, so the NPC patient waits and the doctor pulses him. */
  let consultMode = false;
  const setActor = (a: Actor, x: number, z: number, heading: number, pose: PersonPose, action: PersonAction | null, dt: number, speed = 0) => {
    a.p.root.position.set(x, 0, z);
    if (a.pose !== pose) { a.p.setPose(pose, { surface: pose === "sit" ? 0.4 : 0, blend: dt === 0 ? 0 : 0.45 }); a.pose = pose; }
    if (a.action !== action) { a.p.setAction(action); a.action = action; }
    a.heading = heading;
    a.plate.position.y = pose === "sit" ? 1.34 : 1.58;
    a.p.update(Math.min(dt, 0.1), speed, heading);
  };

  const update = (t: number) => {
    const dt = Math.max(0, Math.min(0.1, t - lastT));
    const jump = t < lastT || t - lastT > 1;
    lastT = t;
    const idx = Math.floor(t / CYCLE) % 4;
    const ph = t % CYCLE;
    const patient = TCM_PATIENTS[idx]!;
    const waitingNames = [0, 1, 2, 3].filter((i) => i !== idx).map((i) => TCM_PATIENTS[i]!.name);
    const phaseText = consultMode ? "陳醫師為小團把脈中" : ph < 4 ? "護士喊名字" : ph < 10 ? "進診室" : ph < 25 ? "陳醫師把脈問診" : ph < 35 ? "候診區等抓藥" : ph < 41 ? "抓藥稱藥包藥" : "付錢取藥";
    drawBoard(patient.name, waitingNames, phaseText);
    bubble.visible = ph < 4.2;
    if (bubble.visible) drawBubble(patient.name);
    packet.visible = ph >= 36 && ph < 43;
    if (packet.visible) packetMat.color.set(patient.packetColor);
    coins.visible = ph >= 39 && ph < 43;
    beam.rotation.z = ph >= 35 && ph < 41 ? Math.sin(t * 2.4) * 0.09 : 0.02;

    const [doctor, nurse, pharmacist] = actors;
    if (doctor) {
      const action: PersonAction = consultMode ? "pulse" : ph >= 10 && ph < 25 ? "pulse" : ph >= 25 && ph < 28 ? "type" : ph >= 7 && ph < 10 ? "talk" : "read";
      setActor(doctor, DOCTOR_SEAT[0], DOCTOR_SEAT[1], 0, "sit", action, jump ? 0 : dt);
    }
    if (nurse) {
      const calling = ph < 4.2;
      const heading = calling ? Math.atan2(-5.4 - NURSE_AT[0], 2.6 - NURSE_AT[1]) : -PI / 2;
      setActor(nurse, NURSE_AT[0], NURSE_AT[1], heading, "stand", calling ? (ph % 2 < 1 ? "wave" : "talk") : "type", jump ? 0 : dt);
    }
    if (pharmacist) {
      // Behind the counter: to the cabinet to grab herbs, back to weigh and wrap.
      let x = 5.6, z = -3.25, heading = 0, action: PersonAction | null = "talk", speed = 0;
      if (ph >= 28 && ph < 35) { // grabbing from the cabinet drawers
        const k = (ph - 28) / 7, swing = Math.sin(k * PI * 3);
        x = 4.6 + swing * 1.5; z = -4.55; heading = PI; action = "press";
      } else if (ph >= 35 && ph < 39) { x = 3.9; z = -3.2; action = "carry"; }
      else if (ph >= 39 && ph < 43) { x = 4.6; z = -3.15; action = ph < 41 ? "press" : "wave"; }
      else if (ph >= 25 && ph < 28) { const q = along([[5.6, -3.25], [4.6, -4.55]], (ph - 25) / 3); x = q.x; z = q.z; heading = q.heading; action = null; speed = 0.55; }
      setActor(pharmacist, x, z, heading, "stand", action, jump ? 0 : dt, speed);
    }
    for (let i = 0; i < 4; i++) {
      const a = actors[3 + i];
      if (!a) continue;
      const seat = WAIT_SEATS[i]!;
      if (i !== idx || consultMode) {
        const idle: PersonAction = i % 3 === 0 ? "phone" : i % 3 === 1 ? "read" : "talk";
        setActor(a, seat[0], seat[1], PI, "sit", idle, jump ? 0 : dt);
        continue;
      }
      // The patient whose turn it is.
      if (ph < 4) setActor(a, seat[0], seat[1], PI, "sit", ph > 2.5 ? "wave" : "phone", jump ? 0 : dt);
      else if (ph < 10) {
        const q = along([seat, [seat[0], 1.15], [-1.75, 1.15], [-1.75, -0.75], [-3.4, -0.95], [PATIENT_SEAT[0], -1.25], PATIENT_SEAT], (ph - 4) / 6);
        setActor(a, q.x, q.z, q.heading, "stand", null, jump ? 0 : dt, 0.85);
      } else if (ph < 25) {
        // Hand flat on the desk, 陳醫師's fingers on the wrist.
        setActor(a, PATIENT_SEAT[0], PATIENT_SEAT[1], PI, "sit", "pulseArm", jump ? 0 : dt);
      } else if (ph < 35) {
        if (ph < 31) {
          const q = along([PATIENT_SEAT, [-3.4, -0.95], [-1.75, -0.75], [-1.75, 1.5], [-0.55, 2.65], [0.75, 2.65], [2.6, 1.7], BENCH_SEAT], (ph - 25) / 6);
          setActor(a, q.x, q.z, q.heading, "stand", "carry", jump ? 0 : dt, 0.85);
        } else setActor(a, BENCH_SEAT[0], BENCH_SEAT[1], PI, "sit", "read", jump ? 0 : dt); // prescription in hand, waiting
      } else if (ph < 39) setActor(a, BENCH_SEAT[0], BENCH_SEAT[1], PI, "sit", "read", jump ? 0 : dt);
      else if (ph < 43) {
        if (ph < 40) {
          const q = along([BENCH_SEAT, [3.9, -0.6], COUNTER_FRONT], ph - 39);
          setActor(a, q.x, q.z, q.heading, "stand", "carry", jump ? 0 : dt, 0.7);
        } else setActor(a, COUNTER_FRONT[0], COUNTER_FRONT[1], PI, "stand", ph < 41.5 ? "press" : "carry", jump ? 0 : dt);
      } else {
        const q = along([COUNTER_FRONT, [1.2, 0.6], [0.75, 2.65], [-0.55, 2.65], [-3.9, 4.4], [-3.9, 5.15], [-3.9, 4.4], [seat[0], 4.55], seat], (ph - 43) / 5);
        setActor(a, q.x, q.z, q.heading, "stand", "carry", jump ? 0 : dt, 0.9);
      }
    }
  };
  update(0); yield;

  return {
    group, size: [16.4, 11.4], obstacles, spots: {}, people: [],
    update,
    life: {
      begin(step) { consultMode = step === "consult"; },
      people,
      peopleTaps: CAST.map((_, i) => ({
        id: `npc-tcm-${i}`,
        at: () => {
          const a = actors[i];
          if (!a) return null;
          const q = a.p.root.position;
          return [q.x, q.y, q.z] as [number, number, number];
        },
      })),
      taps: [
        { label: "候診區", line: "候診區：病人坐著等，護士阿玲喊名字，叫號牌顯示下一位", step: "wait", box: [-4.6, 0.8, 2.9, 6.4, 1.6, 3.6] },
        { label: "中醫診室", line: "中醫診室：陳醫師坐著把脈，病人手放桌上脈枕，手指搭手腕", step: "consult", box: [-4.4, 0.9, -2.6, 3.4, 1.8, 3.2] },
        { label: "抓藥部", line: "抓藥部：中藥櫃抓藥、銅秤稱藥、包成藥包，付錢進小團小鼠錢包", step: "herbs", box: [4.1, 1.0, -3.9, 6.6, 2.0, 3.4] },
        { label: "叫號牌", line: "叫號牌：請下一位病人進中醫診室", step: "main", box: [-5.15, 1.32, 0.2, 2.1, 1.25, 0.4] },
        { label: "拔罐刮痧針灸", line: "治療床：拔罐看罐印、刮痧出痧、針灸扎穴位", step: "treat", box: [-7.2, 0.6, -1.35, 1.1, 1.2, 2.3] },
      ],
      pokes: [0, 2, 6, 12, 20, 27, 32, 37, 40.5, 45, 52, 70].map((t) => () => update(t)),
    },
  };
}
