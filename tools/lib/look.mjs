/* Presses buttons in the real page, lets time pass, says what everybody does, takes a picture. */
import path from "node:path";
import { OUT } from "./build.mjs";
import { openPage } from "./page.mjs";

/** steps: "出門>去玩@8" = press these two, then 8 seconds pass. */
export async function look(dir, steps, { at, out = path.join(OUT, "look.png"), wait = 12, turn, walk = false } = {}) {
  const t0 = Date.now();
  const p = await openPage(dir, { at, walk: walk !== false });
  if (!p) return { skipped: true };
  const faults = [];
  try {
    for (const raw of steps) {
      const [path_, sec] = raw.split("@");
      for (const name of path_.split(">").filter(Boolean)) if (!(await p.press(name))) {
        faults.push(`no button "${name}" (${raw})`);
        console.log(`  there are: ${(await p.buttons()).join(" | ")}`);
      }
      await p.shut();
      await p.ready();
      await p.skip(Number(sec ?? wait));
    }
    if (!steps.length) await p.skip(wait);
    if (turn !== undefined) await p.run((y) => __HOME_DEBUG__.look(y), Number(turn));
    await p.open();
    const cost = await p.picture(out);
    for (const [who, q] of Object.entries(await p.people())) {
      console.log(`  ${who.padEnd(4)} ${q.area}  ${q.spot ?? "-"}${q.goal !== q.spot ? ` -> ${q.goal}` : ""}  ${q.phase}${q.arrived ? " (arrived)" : ""}  pose=${q.pose} action=${q.action ?? "-"}  x=${q.x} z=${q.z}`);
    }
    console.log(`  one picture: ${cost.calls} draw calls, ${Math.round(cost.triangles / 1000)}k triangles`);
    console.log(`  picture: ${path.relative(process.cwd(), path.resolve(out))}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    faults.push(...new Set(p.errors));
  } finally { await p.close(); }
  return { faults };
}
