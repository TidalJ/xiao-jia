import * as THREE from "three";
import { stays } from "./clearing";
import { buildPlace as buildClinic } from "./parts/clinic/place";
import { DOORS, ENTRANCE } from "./parts/clinic/plan";
import { cc0Names, registerCc0 } from "./parts/shared/cc0";
import { mat, put, rbox, type ColorName } from "./parts/shared/kit";
import { buildSucculentTrio } from "./parts/plants-decor/plants";
import { clinicActs } from "./placesClinicActs";
import { visitors, type Extra, type RawPlace, type RoundsView } from "./placesTypes";

/* ------------------------------------------------------------------ */
/* The clinic: the finished place brings its own staff, patients and   */
/* two little stories (blood pressure; the police and the ambulance).  */
/* Here the couple is fitted in between them.                          */
/* ------------------------------------------------------------------ */

type Clinic = ReturnType<typeof buildClinic>;
export type ClinicRaw = RawPlace & { clinic: Clinic };

/** Two small models come from an outside collection; a pot and a few books of our own stand in their places. */
const NOTHING_FROM_OUTSIDE = {
  models: { book_set: [], cactus_small_A: [] },
  tex: { furniture: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", kitchen: "" },
};
function fillIn(p: Clinic): void {
  const table = p.pieces.magazines!;
  const pot = buildSucculentTrio();
  pot.scale.setScalar(0.62);
  pot.position.set(table.position.x - 0.13, 0.405, table.position.z - 0.1);
  p.group.add(pot);
  const row = new THREE.Group();
  row.position.copy(p.pieces.shelf!.position);
  row.rotation.copy(p.pieces.shelf!.rotation);
  let x = -0.654;
  for (const [color, w, h] of [["denim", 0.04, 0.155], ["cream", 0.03, 0.142], ["rose", 0.036, 0.16], ["sage", 0.028, 0.148], ["butter", 0.04, 0.156]] as [ColorName, number, number][]) {
    put(row, rbox(w, h, 0.118, 0.007), mat(color, "satin"), { at: [x + w / 2, 0.3505 + h / 2, -0.03] });
    x += w + 0.003;
  }
  p.group.add(row);
  /* TCM department in the rest area: herb cabinet (drawer grid), counter,
     brass scale, herb piles and finished packets in different paper colours. */
  const tcm = new THREE.Group();
  const cab = new THREE.Group(); cab.position.set(11.45, 0, -0.6); cab.rotation.y = -Math.PI / 2;
  put(cab, rbox(3.2, 1.9, 0.42, 0.02), mat("walnut", "satin"), { at: [0, 0.95, 0] });
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) {
    put(cab, rbox(0.34, 0.24, 0.03, 0.008), mat(r % 2 ? "honey" : "oak", "satin"), { at: [-1.4 + c * 0.4, 0.28 + r * 0.29, 0.22] });
    put(cab, rbox(0.1, 0.05, 0.012, 0.004), mat("cream"), { at: [-1.4 + c * 0.4, 0.31 + r * 0.29, 0.24] });
    put(cab, rbox(0.05, 0.02, 0.02, 0.006), mat("brass", "metal"), { at: [-1.4 + c * 0.4, 0.22 + r * 0.29, 0.245] });
  }
  put(cab, rbox(1.1, 0.3, 0.04, 0.01), mat("pine", "satin"), { at: [0, 2.08, 0.1] });
  tcm.add(cab);
  const counter = new THREE.Group(); counter.position.set(10.35, 0, -0.6); counter.rotation.y = -Math.PI / 2;
  put(counter, rbox(2.6, 0.08, 0.62, 0.015), mat("oak", "satin"), { at: [0, 0.8, 0] });
  put(counter, rbox(2.5, 0.72, 0.52, 0.015), mat("honey", "satin"), { at: [0, 0.4, 0] });
  /* brass scale: post, beam, two pans */
  put(counter, rbox(0.05, 0.42, 0.05, 0.01), mat("brass", "metal"), { at: [-0.8, 1.05, 0] });
  put(counter, rbox(0.62, 0.025, 0.025, 0.008), mat("brass", "metal"), { at: [-0.8, 1.27, 0], rot: [0, 0, 0.06] });
  for (const dx of [-1.08, -0.52]) put(counter, rbox(0.24, 0.03, 0.24, 0.01), mat("brass", "metal"), { at: [dx, dx < -0.8 ? 1.12 : 1.16, 0] });
  /* herb piles, each a different colour/size */
  const piles: [number, ColorName, number][] = [[-0.25, "leaf", 0.16], [0.05, "terracotta", 0.12], [0.32, "butter", 0.2], [0.62, "rose", 0.1]];
  for (const [x, color, r] of piles) put(counter, rbox(r * 2, 0.07, r * 2, r * 0.8), mat(color), { at: [x, 0.875, 0.05] });
  /* finished packets: paper colour differs per constitution */
  const papers: ColorName[] = ["butter", "cream", "terracotta", "sage", "lilac"];
  papers.forEach((color, i) => put(counter, rbox(0.24, 0.09, 0.3, 0.02), mat(color, "satin"), { at: [0.95, 0.89 + i * 0.095, -0.05], rot: [0, i % 2 ? 0.12 : -0.08, 0] }));
  /* cupping jars + needle case on the counter */
  for (let i = 0; i < 4; i++) put(counter, rbox(0.11, 0.13, 0.11, 0.04), mat("glass", "glass"), { at: [-1.15 + i * 0.16, 0.905, -0.18] });
  put(counter, rbox(0.34, 0.04, 0.12, 0.01), mat("walnut", "satin"), { at: [0.35, 0.86, -0.2] });
  tcm.add(counter);
  p.group.add(tcm);
}

export function buildClinicPlace(): ClinicRaw {
  if (!cc0Names().includes("book_set")) registerCc0(NOTHING_FROM_OUTSIDE);
  const clinic = buildClinic({ crowd: false });
  fillIn(clinic);
  return {
    clinic, group: clinic.group, size: clinic.size, spots: clinic.spots,
    // the herb cabinet and its counter, as solid as everything else
    obstacles: [...clinic.obstacles, [10.35, -0.6, 0.52, 2.5], [11.46, -0.6, 0.44, 3.2]],
    people: [
      { kind: "doctor", does: "中醫把脈", at: { name: "chen", at: [10.93, 0, 0.5], facing: -Math.PI / 2, pose: "stand", approach: [10.93, 0.5] } },
      { kind: "doctor", does: "抓藥稱藥包藥", at: { name: "ching", at: [10.93, 0, -1.12], facing: -Math.PI / 2, pose: "stand", approach: [10.93, -1.12] } },
    ],
    update: clinic.update,
  };
}

/** Seconds at the start of the blood pressure story in which the doctor types and the reading is normal. */
const CALM = 9;
/** What a tap or a step switches on. */
const SWITCH: Record<string, string> = { "診所飲水機": "water", "洗手台": "wash", "診所廁所": "" };
const STEP: Record<string, string> = {
  "前台登記": "desk", "問診": "consult", "量血壓": "bp", "打針換藥": "inject", "急救": "wait", "診所飲水機": "water", "飲水休息區": "rest", "洗手台": "wash",
};

export function clinicLife(raw: ClinicRaw, ox: number, oz: number): Extra {
  const p = raw.clinic;
  const acts = clinicActs(raw, ox, oz);
  const near = visitors.map(() => new THREE.Vector3(0, 0, 99));
  p.guests.push(...near);
  const bedB = p.pieces["bed-b"]!.userData as { setOccupied?: (on: boolean) => void };
  // 小團 is bigger than the patient the blanket was cut for
  const blanket = p.pieces["bed-b"]!.getObjectByName("mv-blanket-over");
  if (blanket) {
    blanket.scale.y = 1.56;
    blanket.position.y = 0.5 * (1 - 1.56);
  }
  const used = p.interactives.filter((q) => q.animate).map((q) => ({ q, step: SWITCH[q.label], k: 0, on: false }));
  const tube = p.group.getObjectByName("mv-bp-tube");
  let step: string | null = null;
  /** The stories start when somebody comes in, not when the page was opened. */
  let from = 0;
  let last = -10;
  const examined = () => step === "consult" || step === "bp";
  let rounds: RoundsView | null = null;
  /** The tap runs only while the hand is on it. */
  const HANDS: Record<string, readonly string[]> = { water: ["water", "water-2"], wash: ["wash"] };
  const doors = [[ENTRANCE[0], ENTRANCE[1]], ...DOORS.map((d) => [(d.p[0] + d.q[0]) / 2, (d.p[1] + d.q[1]) / 2])] as [number, number][];
  return {
    scripts: acts.scripts,
    meet(r) { rounds = r; acts.meet(r); },
    cast: acts.cast,
    begin(next) {
      acts.begin(next);
      const was = examined();
      step = next;
      if (was !== examined()) from = last;
      for (const u of used) u.on = false;
    },
    update(t, night) {
      if (t - last > 1 || t < last) from = t;
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      for (const [i, v] of visitors.entries()) near[i]!.set(v.x - ox, 0, v.z - oz);
      const s = t - from;
      acts.react(t);
      if (blanket && blanket.visible !== acts.covered()) bedB.setOccupied?.(!blanket.visible);
      p.update(examined() ? s % CALM : s, night);
      // while one of the two is examined, the patient's chair is theirs
      const { "patient-d": patient } = p.crowd;
      p.setTags(step !== "consult");
      if (examined()) {
        if (patient) patient.root.visible = false;
        if (tube) tube.visible = false;
      }
      for (const u of used) {
        const goal = u.on || HANDS[u.step ?? ""]?.some((id) => rounds?.by(id)) ? 1 : 0;
        if (u.k === goal && !goal) continue;
        u.k += Math.max(-dt * 1.5, Math.min(dt * 1.5, goal - u.k));
        u.q.animate!(u.k, t);
      }
    },
    people(dress) {
      const known = new Set(Object.values(p.crowd));
      const more = p.nextPerson();
      for (const q of Object.values(p.crowd)) if (!known.has(q)) { stays(q.root); dress(q.root); }
      return !more;
    },
    peopleTaps: (["receptionist", "doctor", "nurse", "paramedic", "officer-a", "officer-b", "visitor", "patient-a", "patient-b", "patient-c", "patient-d", "patient-e"] as const)
      .map((role, i) => ({
        id: `npc-clinic-${i}`,
        at: () => {
          const person = p.crowd[role];
          if (!person || !person.root.visible) return null;
          const q = person.root.position;
          return [q.x, q.y, q.z] as [number, number, number];
        },
      })),
    taps: p.interactives.map((q) => ({ label: q.label, line: q.toast(true), step: STEP[q.label], box: [q.box[0], q.box[4] / 2, q.box[1], q.box[2], q.box[4], q.box[3]] })),
    tap(label) {
      const q = p.interactives.find((r) => r.label === label);
      const u = used.find((v) => v.q === q);
      if (u) u.on = !u.on;
      return q?.toast(u ? u.on : true) ?? "";
    },
    pokes: [
      ...[3, 16, 23, 28, 36.5, 41, 43.8, 45.2, 50, 56.5, 62, 70.4, 75, 92].map((t, i) => () => p.update(t, i % 3 === 1)),
      ...doors.map(([x, z], i) => () => { near[0]!.set(x, 0, z); p.update(200 + i * 5, false); near[0]!.set(0, 0, 99); }),
      ...used.flatMap(({ q }, i) => [1, 0].map((k) => () => q.animate!(k, 40 + i * 1.7 + k))),
      () => bedB.setOccupied?.(true), () => bedB.setOccupied?.(false),
      () => p.update(300, true), () => p.update(302, false),
    ],
  };
}
