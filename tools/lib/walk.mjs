/* Do they really walk? Sends the two to places and home again, tenth by tenth of a second, without pictures:
   nobody may move further in one step than legs can, nobody may stay on the way. */
import { openPage } from "./page.mjs";

const HOME = { tuan: { spot: "sofa.tuan" }, shu: { spot: "sofa.shu" }, cat: { spot: "sofa.cat", pose: "side", action: null } };
const AT = (his, hers = his) => ({
  tuan: his ? { spot: `${his}/main.tuan` } : HOME.tuan, shu: hers ? { spot: `${hers}/main.shu` } : HOME.shu, cat: { spot: "nest.cat" },
});
export const TOWN = ["clinic", "market", "it", "pool", "gym", "travel", "play", "tcm", "clothing", "jewelry", "estate", "hospital", "babyshop", "carshop", "garden"];
/** Other minds on the way: [scene, seconds]; null = until they are there. */
const MINDS = [
  [AT("clinic"), 30], [AT("market"), null], [HOME, 14], [AT("play"), null], [HOME, null],
  [AT("it", null), null], [AT("it", "clinic"), null], [AT("gym"), null], [HOME, null],
];
/** Metres in a tenth of a second: a quick walk. */
const LEGS = 0.3;
/** Between two moments; somebody in a house nobody has looked into may already stand at its door. */
const moved = (a, b) => (a[2] || b[2] ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0);
/** Longest way through the town, in seconds. */
const LONGEST = 130;

/** Tenths of seconds in the page, until they are there or `n` have passed. */
const steps = ([n, stop]) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    __HOME_DEBUG__.skip(0.05);
    __HOME_DEBUG__.skip(0.05);
    const { tuan: t, shu: s } = __HOME_DEBUG__.people();
    const there = t.arrived && s.arrived;
    out.push({ t: [t.x, t.z, t.seen], s: [s.x, s.z, s.seen], areas: `${t.area}|${s.area}`, open: __HOME_DEBUG__.area, there, goals: `${t.goal} ${s.goal}` });
    if (stop && there && i > 5) break;
  }
  return out;
};

async function go(p, name, scene, seconds, last) {
  await p.run((s) => __HOME_DEBUG__.scene(s), scene);
  const r = [], most = (seconds ?? LONGEST) * 10;
  while (r.length < most && !(seconds === null && r.at(-1)?.there)) {
    r.push(...await p.run(steps, [Math.min(50, most - r.length), seconds === null]));
    await p.run(() => __HOME_DEBUG__.build()); // here the time runs faster than a phone can build
  }
  let far = 0, when = 0;
  for (const [i, q] of r.entries()) {
    const b = r[i - 1] ?? last ?? q;
    const d = Math.max(moved(b.t, q.t), moved(b.s, q.s));
    if (d > far) [far, when] = [d, i / 10];
  }
  const end = r.at(-1), way = r.map((q) => q.areas).filter((a, i, l) => a !== l[i - 1]).join(" > ");
  console.log(`  ${name.padEnd(16)} ${(r.length / 10).toFixed(0).padStart(4)} s  longest step ${far.toFixed(2)} m  ${way}`);
  const faults = [];
  if (far > LEGS) faults.push(`${name}: moved ${far.toFixed(1)} m at once after ${when} s`);
  if (seconds === null && !end.there) faults.push(`${name}: not there after ${LONGEST} s (${end.goals})`);
  return { faults, end };
}

/** places: some of TOWN; "minds": changes of mind and one going alone. */
export async function walk(dir, places) {
  const p = await openPage(dir, { at: "sat 20:00", walk: true });
  if (!p) return { skipped: true };
  const faults = [];
  let last;
  const run = async (name, scene, seconds = null) => {
    const r = await go(p, name, scene, seconds, last);
    faults.push(...r.faults);
    last = r.end;
  };
  try {
    await run("home", HOME);
    for (const id of places) {
      if (id === "minds") for (const [i, [scene, seconds]] of MINDS.entries()) await run(`minds ${i + 1}`, scene, seconds);
      else { await run(`to ${id}`, AT(id)); await run(`home from ${id}`, HOME); }
    }
    faults.push(...new Set(p.errors));
  } finally { await p.close(); }
  return { faults };
}
