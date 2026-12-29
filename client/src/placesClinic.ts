import * as THREE from "three";
import { stays } from "./clearing";
import { steps as clinicParts } from "./parts/clinic/place";
import { DOORS, ENTRANCE } from "./parts/clinic/plan";
import { cc0Names, registerCc0 } from "./parts/shared/cc0";
import { mat, put, rbox, type ColorName } from "./parts/shared/kit";
import { buildSucculentTrio } from "./parts/plants-decor/plants";
import { clinicActs } from "./placesClinicActs";
import { visitors, type Built, type Extra, type RawPlace, type RoundsView } from "./placesTypes";

/* ------------------------------------------------------------------ */
/* The clinic: the finished place brings its own staff, patients and   */
/* two little stories (blood pressure; the police and the ambulance).  */
/* Here the couple is fitted in between them.                          */
/* ------------------------------------------------------------------ */

type Clinic = Built<typeof clinicParts>;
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
}

export function* clinicSteps(): Generator<unknown, ClinicRaw> {
  if (!cc0Names().includes("book_set")) registerCc0(NOTHING_FROM_OUTSIDE);
  const clinic = yield* clinicParts({ crowd: false });
  fillIn(clinic);
  yield;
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
    cast: acts.cast, rest: acts.rest,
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
