import * as THREE from "three";
import type { buildPlace as buildOffice } from "./parts/office/place";
import { freeze } from "./placesKit";
import { officeActs } from "./placesOfficeActs";
import type { Extra, RawPlace } from "./placesTypes";

/* The office: a machine runs and a door is open while one of the two has the hand on it, or after a tap. */

/** So long after the last movement a machine is still looked after: the steam goes, the cup empties. */
const SETTLE = 3;

export function officeLife(raw: RawPlace, ox: number, oz: number): Extra {
  const p = raw as ReturnType<typeof buildOffice>;
  const acts = officeActs(p, ox, oz);
  /** What the two do when one of these is tapped. */
  const uses: Record<string, string> = {
    "茶水間咖啡機": "coffee", "茶包盒": "coffee", "公司零食櫃": "snacks", "公司冰箱": "lunch", "飲水機": "water", "茶水間微波爐": "lunch",
    "午休餐桌": "lunch", "會議室開會": "meeting", "小團工位": "main",
  };
  const still = ["會議室門", "公司大門"];
  /** These move by themselves all the time. */
  const alone = ["午休餐桌", "會議室開會", "小團工位"];
  const taps: Extra["taps"] = [];
  for (const q of p.interactives) {
    if (q.label === "會議室門") q.apply(1, 0); // stays open
    if (still.includes(q.label)) { freeze(q.piece); continue; }
    const b = new THREE.Box3().setFromObject(q.piece);
    const c = b.getCenter(new THREE.Vector3());
    const e = b.getSize(new THREE.Vector3());
    taps.push({ label: q.label, line: q.toast(true), step: uses[q.label], box: [c.x, c.y, c.z, e.x, e.y, e.z] });
  }
  const used = p.interactives.filter((q) => !still.includes(q.label) && !alone.includes(q.label)).map((q) => ({ q, k: 0, on: false, rest: 0 }));
  let last = 0;
  return {
    taps,
    scripts: acts.scripts,
    meet: acts.meet,
    cast: acts.cast,
    tap(label) {
      const u = used.find((v) => v.q.label === label);
      if (!u) return p.interactives.find((q) => q.label === label)?.toast(true) ?? "";
      u.on = !u.on;
      return u.q.toast(u.on);
    },
    begin(next, now) {
      acts.begin(next, now);
      for (const u of used) u.on = false;
    },
    tick(t) {
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      acts.tick(t);
      for (const u of used) {
        const goal = u.on ? 1 : acts.goal(u.q.label);
        if (goal || u.k) u.rest = SETTLE;
        else if ((u.rest -= dt) < 0 && !acts.busy(u.q.label)) continue;
        u.k += Math.max(-dt * 1.5, Math.min(dt * 1.5, goal - u.k));
        acts.opened(u.q.label, u.k);
        u.q.apply(u.k, t);
      }
    },
    pokes: used.flatMap(({ q }, i) => [1, 0].map((k) => () => q.apply(k, 40 + i * 1.7 + k))),
  };
}
