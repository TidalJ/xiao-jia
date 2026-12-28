/* The finished clinic: shell, furniture, people, vehicles. buildPlace() is what the game uses; README.md explains it. */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, put, type Anchor, type ColorName, type Piece } from "../shared/kit";
import { ENTRANCE, PLACE_SIZE, X, Z } from "./plan";
import { shellSteps } from "./shell";
import * as R from "./reception";
import * as Wt from "./waiting";
import * as Cs from "./consult";
import * as Wd from "./ward";
import * as We from "./wardextras";
import * as Wc from "./washroom";
import * as Rs from "./rest";
import * as Am from "./ambulance";
import * as St from "./street";
import * as D from "../plants-decor/index";
import { buildGuide, buildHandrail, buildZone } from "./extras";
import { personSteps, type ClinicPerson, type ClinicRole } from "./people";
import type { PersonCharacter } from "../characters/types";
import { Painter, paintParts, plain } from "./bake";
import { ambulanceAt, bloodPressureAt, BP_TAGS, incidentAt, makeTracks, policeAt, stretcherAt, Track, type Cue, type Spot, type Step } from "./script";

const PI = Math.PI;
export interface Interactive {
  /** label of the old game */ label: string; /** text shown when tapped; `on` only matters for the two with a switch */ toast: (on: boolean) => string;
  /** tap box: centre x, centre z, width, depth, height */ box: [number, number, number, number, number]; /** key in spots */ spot: string;
  /** moving part: k 0..1 = off..on, t = seconds */ animate?: (k: number, t: number) => void;
}
export interface Place {
  group: THREE.Group; size: [number, number]; obstacles: [number, number, number, number][]; spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  update: (t: number, night: boolean) => void;
  /* more than RULES.md asks for */
  interactives: Interactive[]; pieces: Record<string, Piece>; crowd: Partial<Record<ClinicRole, ClinicPerson>>;
  /** fill with the world positions of 小團, 小鼠, …: doors open for them */ guests: THREE.Vector3[];
  /** works on the next person for 20 to 30 ms and says whether there is more to do: for buildPlace({ crowd: false }) and one call per frame */ nextPerson: () => boolean;
  /** speech and state labels over heads */ setTags: (on: boolean) => void;
  /** laid over the script of one person while the couple is with them; undefined gives them back to it */ cues: Partial<Record<ClinicRole, Cue>>;
  /** another script for one person, with its own clock that starts now (`loop` seconds, or once and then as it ends); null = their own again. `jump`: put there at once */
  stage: (r: ClinicRole, steps: Step[] | null, loop?: number, jump?: boolean) => void;
  /** These are to be made before the others. */
  first: (roles: readonly ClinicRole[]) => void;
}

/** small label over a head, drawn like the old game's text sprites */
function tag(text: string, color: ColorName, w: number): THREE.Sprite {
  const c = document.createElement("canvas"); c.width = 512; c.height = 128; const x = c.getContext("2d");
  if (x) {
    x.font = "800 58px 'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif"; const tw = Math.min(480, x.measureText(text).width + 64);
    x.fillStyle = C[color]; x.beginPath(); x.roundRect(256 - tw / 2, 16, tw, 96, 48); x.fill(); x.lineWidth = 6; x.strokeStyle = "rgba(255,255,255,0.9)"; x.stroke();
    x.fillStyle = "#ffffff"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 256, 66, 440);
  }
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: m, transparent: true, depthTest: false, toneMapped: false }));
  s.scale.set(w, w / 4, 1); s.renderOrder = 40; s.visible = false; s.name = "mv-tag"; return s;
}

/** pieces whose doors, drawers and wheels nothing in the clinic uses: they are frozen as they stand and merged away (fewer draw calls on a phone) */
const STILL = new Set(["zone-desk", "zone-consult", "zone-ward", "zone-beds", "guide-desk", "guide-ward", "guide-wc", "handrail", "console", "fig", "linen-cabinet", "clock", "wc-art", "wc-plant", "window-seat", "rug-3", "reading-chair", "toys", "palm", "reception-stool", "doctor-chair", "patient-chair", "scale", "step", "sink", "waiting", "waiting-table", "umbrellas", "sanitizer", "aed", "cabinet", "rug", "rug-2", "poster-health", "poster-vaccine", "eye-chart", "lightbox", "desk", "trolley", "laundry", "bedside",
  "curtain", "visitor-stool", "station-stool", "bin", "dryer", "mop", "wet-sign", "wc-sign", "wc-2", "rest", "rest-poster", "magazines", "fruit", "wheelchair", "shelf", "mailbox", "bikes", "street-bench", "tree-1", "planter-1", "planter-2", "planter-3", "armchair-1", "armchair-2", "bollard-1", "bollard-2", "bollard-3", "bollard-4", "bed-a"]);
const twins = new Map<string, THREE.Material>();
function freeze(p: THREE.Object3D) {
  const gone: THREE.Object3D[] = [];
  p.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!o.visible || (m && m.transparent && m.opacity < 0.02)) { gone.push(o); return; }
    if (m?.vertexColors) { o.name = "mv-coloured"; return; } // merging would lose the colours
    if (o.name.startsWith("mv-")) o.name = o.name.replace("mv-", "still-");
    if (m && !Array.isArray(m) && !plain(m as THREE.Material)) { const k = [m.type, m.color?.getHex(), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity, m.opacity, m.transparent, m.map?.uuid, m.emissiveMap?.uuid, m.side, m.depthWrite, m.polygonOffset, m.vertexColors].join(); const t = twins.get(k); if (t) (o as THREE.Mesh).material = t; else twins.set(k, m); }
  });
  for (const o of gone) o.removeFromParent();
}

export interface PlaceOptions { /** false: without the twelve people; then call nextPerson() once per frame */ crowd?: boolean; /** false: no labels over heads */ tags?: boolean }
/** the whole clinic at once */
export function buildPlace(o: PlaceOptions = {}): Place { const g = steps(o); for (;;) { const r = g.next(); if (r.done) return r.value; } }

/** The same clinic in short steps that say how far it is (0 to 1); the value of the last `next()` is the place:
    `const g = steps(); let r = g.next(); while (!r.done) { await nextFrame(); r = g.next(); } const clinic = r.value;` */
export function* steps(o: PlaceOptions = {}): Generator<number, Place, void> {
  let done = 0; const tick = () => Math.min(0.99, ++done / (o.crowd === false ? 136 : 235));
  function* run<T>(g: Generator<unknown, T, void>): Generator<number, T, void> { for (;;) { const r = g.next(); if (r.done) return r.value; yield tick(); } }
  const group = new THREE.Group(); group.name = "clinic"; const furniture = new THREE.Group(); furniture.name = "furniture";
  const shell = yield* run(shellSteps()), painter = new Painter(); const obstacles: Place["obstacles"] = [...shell.obstacles]; const pieces: Record<string, Piece> = {}; const spots: Record<string, Anchor> = {};
  const UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();

  /** set a piece down: turned by ry, its anchors become spots "<id>-<anchor>" in the place's own space */
  const set = (id: string, p: Piece, x: number, z: number, ry = 0, y = 0, solid = true): Piece => {
    p.position.set(x, y, z); p.rotation.y = ry; furniture.add(p); pieces[id] = p; if (STILL.has(id)) freeze(p);
    painter.take(p, z > Z.front - 0.3 ? "street" : `${x < -4 ? "west" : x < 5 ? "middle" : "east"}-${z < (x > 5 ? Z.wc : Z.ward) ? "back" : "front"}`, furniture); paintParts(p); const f = p.userData.piece.footprint, c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    if (solid && f[0] > 0) obstacles.push([x, z, f[0] * c + f[1] * s, f[0] * s + f[1] * c]);
    for (const a of p.userData.piece.anchors) {
      const at = v.set(...a.at).applyAxisAngle(UP, ry).add(p.position).toArray(), ap = v.set(a.approach[0], 0, a.approach[1]).applyAxisAngle(UP, ry);
      spots[`${id}-${a.name}`] = { name: `${id}-${a.name}`, at, facing: a.facing + ry, pose: a.pose, approach: [ap.x + x, ap.z + z] };
    }
    return p;
  };
  const wall = (id: string, p: Piece, x: number, y: number, z: number, ry = 0) => set(id, p, x, z, ry, y, false);
  const back = Z.back + 0.08; // face of the back wall

  /* ---- lobby ---- */
  yield tick(); const cabinet = R.buildMedicineCabinet(); yield tick(); set("cabinet", cabinet, -10.0, back + 0.27);
  yield tick(); wall("poster-health", R.buildPosterHealth(), -7.7, 0.98, back); yield tick(); wall("poster-vaccine", R.buildPosterVaccine(), -6.5, 0.98, back);
  yield tick(); const desk0 = R.buildReceptionDesk(); yield tick(); const deskPiece = set("reception", desk0, -7.8, -6.7);
  yield tick(); set("reception-stool", R.buildReceptionStool(), -6.9, -7.95, PI);
  yield tick(); const bench = set("waiting", Wt.buildWaitingBench(), X.west + 0.08 + 0.42, -2.6, PI / 2); void bench;
  yield tick(); wall("rug", Wt.buildRug(), -9.3, 0, -2.6); yield tick(); set("waiting-table", Wt.buildWaitingTable(), -9.45, -2.75);
  yield tick(); set("aed", R.buildAedStand(), X.lobby - 0.08 - 0.23, -3.2, -PI / 2);
  yield tick(); set("sanitizer", Wt.buildSanitizerPost(), -5.95, 2.95, -PI / 2); yield tick(); set("umbrellas", Wt.buildUmbrellaStand(), -10.05, 3.35);
  yield tick(); set("plant-1", Wt.buildPlantTall(), -11.4, 3.25); yield tick(); set("plant-2", Wt.buildPlantTall(), -4.5, -10.15, PI / 2);
  yield tick(); const entrance = set("entrance", Wt.buildEntrance(), ENTRANCE[0], ENTRANCE[1], 0, 0, false);
  for (const s of [-1, 1]) obstacles.push([ENTRANCE[0] + s * 1.24, ENTRANCE[1], 0.52, 0.36]);

  /* ---- consultation room ---- */
  yield tick(); const docDesk = set("desk", Cs.buildDoctorDesk(), -0.6, -8.05); yield tick(); set("doctor-chair", Cs.buildDoctorChair(), -0.6, -8.83);
  yield tick(); set("patient-chair", Cs.buildPatientChair(), 1.5, -7.95, -PI / 2 - 0.25);
  yield tick(); const bp = set("bp", Cs.buildBpMonitor(), 1.5, -6.98); yield tick(); const couch = set("couch", Cs.buildExamCouch(), 3.98, -7.9); yield tick(); set("step", Cs.buildStepStool(), 3.27, -6.9, -PI / 2);
  yield tick(); set("sink", Cs.buildConsultSink(), -2.85, back + 0.29); yield tick(); wall("lightbox", Cs.buildLightbox(), -0.6, 1.15, back); yield tick(); wall("eye-chart", Cs.buildEyeChart(), 1.0, 0.98, back);
  yield tick(); set("scale", Cs.buildHeightScale(), 2.1, back + 0.32); yield tick(); set("plant-3", Wt.buildPlantTall(), -3.52, -5.26, PI);

  /* ---- ward ---- */
  const bedZ = Z.ward + 0.08 + 1.14, xa = -1.55, xb = 1.85;
  yield tick(); yield tick(); const bedA = Wd.buildWardBed(); bedA.userData.setOccupied(true); set("bed-a", bedA, xa, bedZ); yield tick(); set("bed-b", Wd.buildWardBed(), xb, bedZ);
  yield tick(); const vit = set("vitals", Wd.buildVitals(), -0.62, Z.ward + 0.34), iv = set("iv", Wd.buildIvStand(), -2.44, Z.ward + 0.33);
  yield tick(); set("curtain", We.buildCurtainScreen(), 0.15, bedZ - 0.02, PI / 2); yield tick(); set("bedside", We.buildBedsideCabinet(), 0.85, Z.ward + 0.34);
  yield tick(); set("trolley", We.buildNurseTrolley(), -3.6, -3.15, PI / 2); yield tick(); set("visitor-stool", We.buildVisitorStool(), -0.5, -2.55);
  yield tick(); const station = set("station", We.buildNurseStation(), 0.3, -0.3); yield tick(); set("station-stool", We.buildNurseStool(), 0.3, -1.02);
  yield tick(); set("laundry", We.buildLaundryCart(), 4.15, -1.3, -PI / 2); yield tick(); set("plant-4", Wt.buildPlantTall(), -3.55, -1.35, PI / 2);

  /* ---- toilets ---- */
  const wcZ = back + 1.02; yield tick(); const wc1 = set("wc-1", Wc.buildToiletStall(), 5.62, wcZ); yield tick(); set("wc-2", Wc.buildToiletStall({ left: false }), 7.37, wcZ);
  yield tick(); const wash = set("wash", Wc.buildWashCounter(), 10.25, back + 0.33); yield tick(); set("bin", Wc.buildPaperBin(), 8.5, back + 0.22);
  yield tick(); wall("dryer", Wc.buildHandDryer(), X.east - 0.08, 0.6, -8.4, -PI / 2); yield tick(); set("mop", Wc.buildMopSet(), 11.4, -5.68, PI); yield tick(); set("wet-sign", Wc.buildWetFloorSign(), 9.1, -7.2, 0.3);
  yield tick(); wall("wc-sign", Wc.buildWcSign(), 6.95, 0.46, Z.wc + 0.08);

  /* ---- water and rest corner ---- */
  const rz = Z.wc + 0.08; yield tick(); wall("rest-poster", Rs.buildRestPoster(), 8.05, 0.16, rz);
  yield tick(); set("rest", Rs.buildRestBench(), 9.95, rz + 0.4); yield tick(); const disp = set("water", Rs.buildWaterDispenser(), 11.42, rz + 0.3);
  yield tick(); wall("rug-2", Wt.buildRug(), 9.6, 0, -2.35); yield tick(); set("magazines", Rs.buildMagazineTable(), 9.75, -2.5);
  yield tick(); set("armchair-1", Cs.buildPatientChair(), 8.85, -0.85, PI - 0.4); yield tick(); set("armchair-2", Cs.buildPatientChair(), 8.45, -2.65, PI / 2 + 0.15);
  yield tick(); set("shelf", Rs.buildBookShelfLow(), X.east - 0.08 - 0.2, -2.6, -PI / 2); yield tick(); yield tick(); const lamp = set("lamp", Rs.buildFloorLamp(), 11.5, -1.45);
  yield tick(); set("fruit", Rs.buildFruitStand(), 5.1, -4.0 + 0.6, PI / 2); yield tick(); set("wheelchair", Rs.buildWheelchair(), 5.09, -1.35);
  yield tick(); set("plant-5", Wt.buildPlantTall(), 11.4, 3.25, -PI / 2); 

  /* ---- colour zones and guide lines in the floor, handrail, plants and corners that make the big rooms feel lived in ---- */
  yield tick(); wall("zone-desk", buildZone(5.6, 3.5, "sage"), -7.7, 0, -7.15); yield tick(); wall("zone-consult", buildZone(4.5, 3.0, "sky", { thin: 0.35 }), 0.35, 0, -7.95); yield tick(); wall("zone-ward", buildZone(3.4, 2.1, "sage"), 0.3, 0, -0.62); yield tick(); wall("zone-beds", buildZone(5.6, 2.95, "sky", { thin: 0.35 }), 0.15, 0, bedZ + 0.2);
  yield tick(); wall("guide-desk", buildGuide([[-7.8, 3.1], [-7.8, -4.95]], "pine", "前台"), 0, 0, 0); yield tick(); wall("guide-ward", buildGuide([[-7.62, 3.1], [-7.62, 0.15], [-4.75, 0.15]], "denim", "病床"), 0, 0, 0);
  yield tick(); wall("guide-wc", buildGuide([[-7.44, 3.1], [-7.44, 2.5], [5.8, 2.5], [5.8, -4.4]], "rose", "廁所"), 0, 0, 0);
  yield tick(); wall("handrail", buildHandrail(4.6), 0.35, 0, Z.corridor + 0.08); yield tick(); set("console", D.buildConsoleTable(), -3.05, Z.corridor + 0.08 + 0.2);
  yield tick(); set("fig", D.buildFiddleLeafFig(), -11.42, 1.95); yield tick(); set("linen-cabinet", D.buildLinenCabinet(), X.lobby + 0.08 + 0.22, -8.15, PI / 2); yield tick(); wall("clock", D.buildWallClock(), -1.72, 1.3, back);
  yield tick(); wall("wc-art", D.buildArt("leaves", "landscape", "oak"), 6.45, 1.35, back); yield tick(); set("wc-plant", D.buildSnakePlant("porcelain"), 7.1, Z.wc - 0.32);
  /* reading corner by the front window */
  yield tick(); set("window-seat", D.buildWindowSeat(1.8), X.east - 0.08 - 0.32, 1.25, -PI / 2); yield tick(); wall("rug-3", D.buildRoundRug(1.35, "sage"), 9.75, 0, 1.35); yield tick(); set("reading-chair", D.buildReadingChair("cream"), 8.6, 1.95, PI * 0.5); yield tick(); set("toys", D.buildBasket("toys"), 11.45, 2.55);
  yield tick(); set("palm", D.buildArecaPalm("sand"), 7.0, 3.2);

  /* ---- in front of the house ---- */
  const front = Z.front + 0.08; yield tick(); wall("facade-sign", R.buildClinicSign(), -3.0, 0.2, front + 0.01);
  yield tick(); set("planter-1", Wt.buildPlantLow(), -10.8, front + 0.27); yield tick(); set("planter-2", Wt.buildPlantLow(), 3.3, front + 0.27); yield tick(); set("planter-3", Wt.buildPlantLow(), 6.6, front + 0.27);
  yield tick(); set("totem", St.buildClinicTotem(), -10.9, 4.72); yield tick(); set("tree-1", St.buildStreetTree(), 11.2, 5.2); yield tick(); set("street-bench", St.buildStreetBench(), 8.9, 4.75); yield tick(); set("bikes", St.buildBikeRack(), 4.95, 4.75);
  yield tick(); yield tick(); const street1 = set("lamp-1", St.buildStreetLamp(), -11.45, 5.9), street2 = set("lamp-2", St.buildStreetLamp(), 7.3, 5.95); yield tick(); set("mailbox", St.buildMailbox(), 6.3, 5.75);
  for (const [i, x] of [-6.2, -5.4, 3.2, 4.0].entries()) set(`bollard-${i + 1}`, St.buildBollard(), x, 6.05);

  /* anchors that make no sense where the piece stands now */
  for (const n of ["doctor-chair-seat", "bed-a-doctor", "vitals-use", "curtain-use"]) delete spots[n];

  /* ---- names of the old game's places ---- */
  const same = (name: string, from: string) => { spots[name] = { ...spots[from]!, name }; };
  same("前台登記", "reception-use"); same("問診", "patient-chair-seat"); same("量血壓", "bp-use"); same("打針換藥", "bed-b-lie"); same("急救", "aed-use"); same("診所廁所", "wc-1-sit"); same("診所飲水機", "water-use"); same("飲水休息區", "rest-seat-2");
  same("輪椅", "wheelchair-seat"); same("診療床", "couch-lie-flat"); same("藥櫃", "cabinet-use"); same("洗手", "wash-use-2"); same("候診", "waiting-seat-2");
  /* 小鼠's working day: her desk in the ward; she may walk these rounds */
  same("work-shu", "station-seat"); same("round-1", "bed-b-nurse"); same("round-2", "trolley-use"); same("round-3", "cabinet-use"); same("round-4", "water-use");
  spots.entrance = { name: "entrance", at: [ENTRANCE[0], 0, ENTRANCE[1] + 1.35], facing: PI, pose: "stand", approach: [ENTRANCE[0], ENTRANCE[1] + 1.35] };

  /* ---- vehicles and stretcher: whole groups that move ---- */
  const mover = (id: string, p: Piece, z: number) => { const m = new THREE.Group(); m.name = `mv-${id}`; m.position.z = z; p.rotation.y = PI; m.add(p); group.add(m); pieces[id] = p; const q = new Painter(); q.take(m, ""); while (q.waiting) q.put(m); paintParts(m); m.visible = false; return m; };
  yield tick(); const amb = Am.buildAmbulance(); yield tick(); const ambM = mover("ambulance", amb, Z.laneA); yield tick(); const car = St.buildPoliceCar(); yield tick(); const carM = mover("police", car, Z.laneB); yield tick(); const str = Am.buildStretcher(), strM = mover("stretcher", str, 0); str.rotation.y = 0;

  /* ---- incident: small cartoon marks on the floor ---- */
  const red = mat("rose", "gloss").clone(); red.color.set("#c9444e"); const puddle = new THREE.Group(); puddle.name = "mv-puddle"; puddle.position.set(-10.82, 0.006, -0.08); puddle.visible = false;
  for (const [x, z, r] of [[0, 0, 0.13], [0.16, 0.07, 0.045], [-0.13, 0.1, 0.035], [0.05, 0.16, 0.03]] as const) { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 24), red); d.rotation.x = -PI / 2; d.position.set(x, 0, z); d.receiveShadow = true; puddle.add(d); }
  mergeStatic(puddle); group.add(puddle);

  /* ---- everything that never moves becomes a handful of meshes ---- */
  yield tick(); painter.take(shell.group, "shell"); paintParts(shell.group); yield tick(); mergeStatic(shell.group);
  yield tick(); furniture.updateMatrixWorld(true); mergeStatic(furniture); group.add(shell.group, furniture);
  while (painter.waiting) { yield tick(); painter.put(furniture); }

  /* ---- people ---- */
  const alias: Record<string, string> = { "waiting-1": "waiting-seat-1", "waiting-2": "waiting-seat-2", "waiting-3": "waiting-seat-3", "waiting-4": "waiting-seat-4", staff: "reception-staff", doctor: "desk-doctor", "ward-desk": "station-seat", "consult-patient": "patient-chair-seat", "couch-lie": "couch-lie-flat", "couch-sit": "couch-sit" };
  const spotOf = (n: string): Spot => { const a = spots[alias[n] ?? n]; if (!a) throw new Error(`clinic: no spot ${n}`); return { x: a.at[0], y: a.at[1], z: a.at[2], facing: a.facing }; };
  const tracks = makeTracks(spotOf); const crowd: Place["crowd"] = {}; const seen: Partial<Record<ClinicRole, number>> = {};
  const cues: Place["cues"] = {}, cued: Partial<Record<ClinicRole, boolean>> = {}, other: Partial<Record<ClinicRole, { track: Track; from: number; loop: number; jump: boolean }>> = {}; let clock = 0;
  const stage: Place["stage"] = (r, steps, loop = 0, jump = false) => { if (!steps) { if (other[r]) { delete other[r]; seen[r] = -1; } return; } other[r] = { track: new Track(steps, 1e9), from: clock, loop, jump }; seen[r] = -1; };
  const DOES: Record<ClinicRole, string> = {
    receptionist: "前台接待，打電話報警、叫救護車", doctor: "問診，急救，送藥", nurse: "病房護理站值班，跑去包紮", paramedic: "推擔架床，送傷者上救護車", "officer-a": "制止打人者，帶上警車", "officer-b": "制止打人者，帶上警車",
    visitor: "滑手機，突然失控推人，被警察帶走", "patient-a": "候診看書", "patient-b": "候診滑手機", "patient-c": "候診，被推倒，包紮後上救護車", "patient-d": "量血壓，暈倒平躺，恢復，頭暈吃藥", "patient-e": "躺在病床上吊點滴",
  };
  const people = (Object.keys(tracks) as ClinicRole[]).map((r) => { const s = tracks[r].sample(0); return { kind: r, at: { name: r, at: [s.x, s.leg.surface, s.z], facing: s.h, pose: s.leg.pose === "sleep" ? "sleep" : s.leg.pose === "sit" ? "sit" : "stand", approach: [s.x, s.z] } as Anchor, does: DOES[r] }; });
  const cuff = Cs.buildBpCuff(), tubeM = mat("denim", "satin"), tube = new THREE.Mesh(new THREE.BufferGeometry(), tubeM); tube.name = "mv-bp-tube"; tube.visible = false; tube.castShadow = true; group.add(tube); let tubeFor = -1;
  /* a little tray with a glass of water and a pill bottle, carried by the doctor when the pressure is high */
  const tray = new THREE.Group(); tray.name = "mv-medicine"; tray.visible = false; tray.position.set(0, 0.68, 0.33);
  put(tray, lathe([[0, 0], [0.115, 0], [0.13, 0.022], [0.12, 0.022], [0.108, 0.008], [0, 0.008]], 24), mat("oak", "satin")); put(tray, lathe([[0, 0], [0.03, 0], [0.036, 0.085], [0.031, 0.085], [0.027, 0.01], [0, 0.01]], 14), mat("glass", "glass"), { at: [0.045, 0.01, 0.01] }); put(tray, cyl(0.029, 0.026, 0.055, 14), mat("water", "gloss"), { at: [0.045, 0.045, 0.01] });
  put(tray, cyl(0.03, 0.03, 0.06, 14), mat("porcelain", "satin"), { at: [-0.05, 0.04, 0] }); put(tray, cyl(0.032, 0.032, 0.022, 14), mat("rose", "satin"), { at: [-0.05, 0.081, 0] }); mergeStatic(tray);

  /** puts one person where the script has them at t */
  const act = (r: ClinicRole, t: number, dt: number, jump: boolean, S: ReturnType<typeof stretcherAt>) => {
    const p = crowd[r]!, own = other[r], tr: Track = own?.track ?? tracks[r], since = own ? Math.max(0, clock - own.from) : t, s = tr.sample(own?.loop ? since % own.loop : since), l = s.leg; let { x, y, z, h } = s; if (own?.jump) { own.jump = false; jump = true; }
    if (l.ride) { const sn = Math.sin(S.turn), cs = Math.cos(S.turn); x = S.x + sn * 0.1; z = S.z + cs * 0.1; y = S.y - 0.3 * S.fold; h = S.turn; }
    if (l.push) { x = S.x + Math.sin(S.turn) * 1.3 * l.push; z = S.z + Math.cos(S.turn) * 1.3 * l.push; if (Math.abs(S.z - Z.laneA) < 0.4) x = Math.max(x, -0.2); h = S.turn + (l.push > 0 ? PI : 0); }
    const fresh = seen[r] !== l.i, was = p.root.visible, hard = jump || (!was && !l.hidden); p.root.visible = !l.hidden;
    const px = p.root.position.x, pz = p.root.position.z; p.root.position.set(x, y, z);
    if (fresh || hard) {
      seen[r] = l.i; const b = hard ? 0 : l.blend; if (p.pose !== l.pose || hard || (l.pose !== "stand" && !l.ride)) p.setPose(l.pose, { surface: l.surface, blend: b });
      p.setAction(l.action, { drink: "tea", at: l.hand ? new THREE.Vector3(...l.hand) : undefined }); p.setMood(l.mood); p.setExpression(l.face); p.setBandage(l.bandage); p.setWound(l.wound);
    }
    const q = cues[r];
    if (q) { cued[r] = true; if (q.h !== undefined && !s.moving) h = q.h; p.setAction(q.action !== undefined ? q.action : l.action, { drink: "tea", at: q.hand ?? null, targets: q.targets ?? null }); p.setMood(q.mood !== undefined ? q.mood : l.mood); p.setExpression(q.face !== undefined ? q.face : l.face); p.setLookAt(q.look ?? null); (p as PersonCharacter).setCarry?.(q.carry ?? null); }
    else if (cued[r]) { cued[r] = false; p.setAction(l.action, { drink: "tea" }); p.setMood(l.mood); p.setExpression(l.face); p.setLookAt(null); (p as PersonCharacter).setCarry?.(null); }
    if (l.hidden) return; if (hard) p.snap(x, z, h);
    const speed = hard || !(s.moving || l.push) ? 0 : Math.min(3, Math.hypot(x - px, z - pz) / Math.max(dt, 1e-3)); p.update(dt, speed, h);
  };
  // the two in the beds come first: somebody starts looking after them right away
  const waiting = Object.keys(tracks) as ClinicRole[];
  let making: Generator<void, ClinicPerson, void> | null = null;
  /** Whoever is needed soonest; the one in the making is finished before. */
  const first = (roles: readonly ClinicRole[]) => { const now = making ? waiting.splice(0, 1) : [], soon = roles.filter((r) => waiting.includes(r)); const rest = waiting.filter((r) => !soon.includes(r)); waiting.length = 0; waiting.push(...now, ...soon, ...rest); };
  const nextPerson = () => {
    const r = waiting[0]; if (!r) return false; making ??= personSteps(r); const q = making.next(); if (!q.done) return true;
    const p = q.value; making = null; waiting.shift(); p.root.visible = false; group.add(p.root); crowd[r] = p;
    if (r === "patient-d") { cuff.position.set(0, -0.105, 0); cuff.scale.setScalar(0.72); p.upperArm.add(cuff); }
    if (r === "doctor") p.root.add(tray);
    act(r, 0, 1 / 60, true, stretcherAt(0)); return waiting.length > 0;
  };
  first(["patient-e", "patient-b"]);
  if (o.crowd !== false) do yield tick(); while (nextPerson());

  /* ---- labels ---- */
  const tags = new THREE.Group(); tags.name = "mv-tags"; tags.visible = o.tags !== false; group.add(tags);
  const T = (text: string, color: ColorName, w = 1.5) => { const s = tag(text, color, w); tags.add(s); return s; };
  const bpTags = Object.fromEntries(Object.entries(BP_TAGS).map(([k, [text, col]]) => [k, T(text, col, 1.7)])) as Record<keyof typeof BP_TAGS, THREE.Sprite>;
  const shoutTag = T("別過來！！", "lilac"), policeTag = T("警察！不許動", "denim"), callTag = T("報警！有人打人", "rose", 1.7), ambTag = T("叫救護車！有人流血", "rose", 1.9);

  /* ---- doors that open for whoever comes near ---- */
  const guests: THREE.Vector3[] = []; const doorAt: { id: string; x: number; z: number; k: number; set: (k: number) => void }[] = [
    { id: "entrance", x: ENTRANCE[0], z: ENTRANCE[1], k: 0, set: (k) => entrance.userData.animate!(k, 0) },
    ...[["consult", X.lobby, -6], ["ward", X.lobby, 0.15], ["consult-ward", 3.7, Z.ward], ["ward-corridor", 3.55, Z.corridor], ["wc", 5.65, Z.wc]].map(([id, x, z]) => ({ id: id as string, x: x as number, z: z as number, k: 0, set: (k: number) => shell.doors[id as string]?.(k) })),
  ];

  let last = -1, dusk = -1; const headPos = new THREE.Vector3();
  const over = (s: THREE.Sprite, r: ClinicRole, up = 0.32) => { const p = crowd[r]; if (!p) return; p.headTop(headPos); group.worldToLocal(headPos); s.position.set(headPos.x, headPos.y + up, headPos.z); };

  const update = (t: number, night: boolean) => {
    const jump = last < 0 || t < last || t - last > 1, dt = jump ? 1 / 60 : t - last; last = t; clock += dt;
    const S = stretcherAt(t), P = policeAt(t), A = ambulanceAt(t), N = incidentAt(t), Q = bloodPressureAt(t);
    /* vehicles */
    for (const [m, p, s] of [[ambM, amb, A], [carM, car, P]] as const) { m.visible = s.visible; if (!s.visible) continue; m.position.x = s.x; m.scale.setScalar(Math.max(0.001, s.scale)); p.userData.animate!(s.doors, t); (p.userData as any).setLights(t, s.siren); (p.userData as any).roll(-s.x); }
    strM.visible = S.visible; strM.position.set(S.x, S.y, S.z); strM.rotation.y = S.turn; if (S.visible) str.userData.animate!(S.fold, t);
    puddle.visible = N.puddle > 0.01; puddle.scale.setScalar(Math.max(0.001, N.puddle));
    /* people */
    for (const r of Object.keys(crowd) as ClinicRole[]) act(r, t, dt, jump, S);
    /* reception phone, blood pressure */
    deskPiece.userData.animate!(N.calling ? 1 : 0, t);
    (bp.userData as any).setBp(Q.sys, Q.dia, Q.pulse, Q.status, Q.tone === "ok" ? "#7ee08a" : Q.tone === "wait" ? "#f2c14e" : "#ff6a6a"); (bp.userData as any).setAlarm(Q.alarm ? (Math.floor(t * 6) % 2 ? 0.1 : 1) : 0);
    const d = crowd["patient-d"]; cuff.visible = Q.worn; (cuff.userData as any).setInflate(Math.min(1, Q.inflate));
    if (d && Q.worn && d.pose === "sit" && !d.busy) {
      const n = Math.floor(t / 2); if (n !== tubeFor) { tubeFor = n; group.updateMatrixWorld(true); const a = group.worldToLocal(bp.localToWorld(new THREE.Vector3(...((bp.userData as any).port as [number, number, number])))), b = group.worldToLocal(cuff.localToWorld(new THREE.Vector3(...((cuff.userData as any).port as [number, number, number])))), m = a.clone().lerp(b, 0.5); m.y = Math.min(a.y, b.y) - 0.16; tube.geometry.dispose(); tube.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 16, 0.011, 6); }
      tube.visible = true;
    } else { tube.visible = false; tubeFor = -1; }
    const bb = t % 48; tray.visible = bb > 38.6 && bb < 40.8; couch.userData.animate!(THREE.MathUtils.smoothstep(bb, 15, 17) * (1 - THREE.MathUtils.smoothstep(bb, 27.6, 29.4)), t);
    vit.userData.animate!(0, t); iv.userData.animate!(0, t);
    /* labels */
    for (const k of Object.keys(bpTags) as (keyof typeof bpTags)[]) { bpTags[k].visible = Q.tag === k; if (Q.tag === k) over(bpTags[k], "patient-d"); }
    shoutTag.visible = N.shout && !N.police; policeTag.visible = N.police; callTag.visible = N.callPolice; ambTag.visible = N.callAmbulance;
    over(shoutTag, "visitor"); over(policeTag, "visitor", 0.4); over(callTag, "receptionist"); over(ambTag, "receptionist");
    /* doors */
    for (const q of doorAt) {
      let near = guests.some((g) => Math.hypot(g.x - q.x, g.z - q.z) < 1.5); if (!near) for (const r of Object.keys(crowd) as ClinicRole[]) { const p = crowd[r]!; if (p.root.visible && Math.hypot(p.root.position.x - q.x, p.root.position.z - q.z) < (q.id === "entrance" ? 1.9 : 1.5)) { near = true; break; } }
      if (S.visible && S.y < 0.1 && Math.hypot(S.x - q.x, S.z - q.z) < 2.4) near = true;
      const k = jump ? (near ? 1 : 0) : THREE.MathUtils.clamp(q.k + (near ? 1 : -1) * dt * 2.4, 0, 1); if (k !== q.k || jump) { q.k = k; q.set(k); }
    }
    /* lights */
    const dk = night ? 1 : 0, nk = dusk < 0 || jump ? dk : THREE.MathUtils.clamp(dusk + Math.sign(dk - dusk) * dt * 1.2, 0, 1);
    if (nk !== dusk) { dusk = nk; shell.setNight(nk); for (const q of [lamp, street1, street2, station, pieces.totem!, pieces["facade-sign"]!]) q.userData.animate?.(nk, t); }
  };

  const at = (id: string, h: number, grow = 0.1): Interactive["box"] => { const q = pieces[id]!, f = q.userData.piece.footprint, c = Math.abs(Math.cos(q.rotation.y)), s = Math.abs(Math.sin(q.rotation.y)); return [q.position.x, q.position.z, f[0] * c + f[1] * s + grow, f[0] * s + f[1] * c + grow, h]; };
  const interactives: Interactive[] = [
    { label: "診所廁所", spot: "診所廁所", box: at("wc-1", 1.15), animate: wc1.userData.animate, toast: (on) => (on ? "廁所沖水啦，嘩啦嘩啦，洗手台鏡子亮晶晶" : "沖乾淨了，記得洗手") },
    { label: "診所飲水機", spot: "診所飲水機", box: at("water", 1.5), animate: disp.userData.animate, toast: (on) => (on ? "飲水機出水咕嚕咕嚕，候診喝杯水休息" : "水接好了，慢慢喝") },
    { label: "飲水休息區", spot: "飲水休息區", box: [9.4, -2.6, 4.8, 4.9, 0.9], toast: () => "飲水休息區：喝杯水坐一坐，輪椅在旁邊隨時用" },
    { label: "前台登記", spot: "前台登記", box: at("reception", 1.2), toast: () => "前台登記：你好，請填資料，醫生馬上叫號" },
    { label: "問診", spot: "問診", box: at("desk", 1.1), toast: () => "醫生問診：哪裡不舒服？量體溫聽診" },
    { label: "量血壓", spot: "量血壓", box: at("bp", 1.05), toast: () => "量血壓：袖帶綁手臂充氣，數字每次都不同；低血壓會暈倒、高血壓會頭暈，醫護馬上搶救" },
    { label: "打針換藥", spot: "打針換藥", box: at("bed-b", 1.0), toast: () => "護士打針換藥，輕輕的別怕" },
    { label: "急救", spot: "急救", box: at("aed", 1.3), toast: () => "候診區：病人不舒服隨時喊醫護急救" },
    { label: "洗手台", spot: "洗手", box: at("wash", 1.0), animate: wash.userData.animate, toast: (on) => (on ? "洗手中，搓一搓" : "洗好了，擦乾手") },
  ];
  void docDesk; yield tick(); update(0, false); last = -1;
  return { group, size: PLACE_SIZE, obstacles, spots, people, update, interactives, pieces, crowd, guests, nextPerson, setTags: (on) => { tags.visible = on; }, cues, stage, first };
}
