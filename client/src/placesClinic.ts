import * as THREE from "three";
import { stays } from "./clearing";
import { buildPlace as buildClinic } from "./parts/clinic/place";
import { DOORS, ENTRANCE } from "./parts/clinic/plan";
import { cc0Names, registerCc0 } from "./parts/shared/cc0";
import { mat, put, rbox, type ColorName } from "./parts/shared/kit";
import { buildSucculentTrio } from "./parts/plants-decor/plants";
import { visitors, type Extra, type RawPlace } from "./placesTypes";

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
}

export function buildClinicPlace(): ClinicRaw {
  if (!cc0Names().includes("book_set")) registerCc0(NOTHING_FROM_OUTSIDE);
  const clinic = buildClinic({ crowd: false });
  fillIn(clinic);
  return {
    clinic, group: clinic.group, size: clinic.size, obstacles: clinic.obstacles, spots: clinic.spots, people: [],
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
  const doors = [[ENTRANCE[0], ENTRANCE[1]], ...DOORS.map((d) => [(d.p[0] + d.q[0]) / 2, (d.p[1] + d.q[1]) / 2])] as [number, number][];
  return {
    begin(next) {
      const was = examined();
      step = next;
      if (was !== examined()) from = last;
      for (const u of used) u.on = false;
      bedB.setOccupied?.(step === "bed");
    },
    update(t, night) {
      if (t - last > 1 || t < last) from = t;
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      for (const [i, v] of visitors.entries()) near[i]!.set(v.x - ox, 0, v.z - oz);
      const s = t - from;
      p.update(examined() ? s % CALM : s, night);
      // one waiting chair and, while one of the two is examined, the patient's chair are theirs
      const { "patient-b": waiting, "patient-d": patient } = p.crowd;
      if (waiting) waiting.root.visible = false;
      p.setTags(step !== "consult");
      if (examined()) {
        if (patient) patient.root.visible = false;
        if (tube) tube.visible = false;
      }
      for (const u of used) {
        const goal = u.on || (step && u.step === step) ? 1 : 0;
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
