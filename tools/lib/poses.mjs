/* `xj.mjs poses`: the sheet of poses.ts as one picture. */
import fs from "node:fs";
import path from "node:path";
import { buildScript, OUT } from "./build.mjs";
import { launch } from "./page.mjs";

/** `glb` = a bound file to try before it goes into the app; without it what the app has now */
export async function poses(glb, { as = "shu", drawn, out = path.join(OUT, "poses.png"), only, size = 240 } = {}) {
  const browser = await launch();
  if (!browser) return { skipped: true };
  try {
    const page = await browser.newPage({ viewport: { width: 8 * Number(size), height: 4 * Number(size) } }),
      faults = [];
    page.on("pageerror", (e) => faults.push(e.message));
    page.on("console", (m) => {
      if (["error", "warning"].includes(m.type()) && !/GL Driver|GPU stall/.test(m.text())) faults.push(m.text());
    });
    await page.setContent('<body style="margin:0"></body>');
    await page.evaluate(
      (v) => {
        globalThis.SHEET = v;
      },
      { kind: as, drawn: !!drawn, only, size: Number(size), file: glb && fs.readFileSync(glb).toString("base64") },
    );
    await page.addScriptTag({ content: await buildScript("poses") });
    await page.waitForFunction(() => document.title.startsWith("done"), null, { timeout: 90000 });
    const said = await page.title();
    if (said.startsWith("done!")) faults.push(said.slice(6));
    else console.log(`one person: ${said.slice(5)}`);
    await page.screenshot({ path: out, clip: await page.locator("canvas").boundingBox() });
    console.log(`picture: ${path.relative(process.cwd(), path.resolve(out))}`);
    return { faults };
  } finally {
    await browser.close();
  }
}
