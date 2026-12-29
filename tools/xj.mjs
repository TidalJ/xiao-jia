#!/usr/bin/env node
/* One command for everything: node tools/xj.mjs <what>. Needs only Node 20 or newer; the first run fetches the packages of
   tools/package.json into tools/node_modules. Nothing outside tools/ is written. */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { ROOT, TOOLS, buildCheck, buildPage, newest } from "./lib/build.mjs";

const HELP = `node tools/xj.mjs try [port]          the app in your own browser, with made-up data; reload the page to see a change
node tools/xj.mjs act <what> [sec]    plays one thing without pictures (10 s): who does what when, hands that miss, people who never arrive
                                        gym/跑步機   item/bookshelf.use   solo/book   activity/balcony   cat/pet   'doing/{"kind":"tv"}'
node tools/xj.mjs map <place|room>    the floor as text: solid, free, every named spot with its numbers     map play     map kitchen
node tools/xj.mjs look [step ...]     presses buttons in the real page and takes a picture (30 s)
                                        look "出門>去玩@8" "做事>盪鞦韆@14" --at "sat 20:00" --out a.png     (@ = seconds that pass)
                                        they are there at once; with --walk yes they need their time
node tools/xj.mjs walk [place ...]    sends them there and home again, says who jumps or never arrives (15 s a place)
                                        walk clinic market     walk all     walk minds (changes of mind, one alone)
node tools/xj.mjs model <in.glb> <out.glb> [--triangles 20000] [--texture 1024]
                                        a generated model: says what is wrong with it and makes it small enough for a phone
node tools/xj.mjs bind <in.glb> <out.glb> --as shu|tuan [--use yes] [--outfit outing]
                                        a generated person on our bones; --use yes puts it into the app  (docs/ai/add-model.md)
node tools/xj.mjs poses [bound.glb] [--as shu] [--out a.png] [--only "sit,walk 1"]
                                        one sheet: standing, walking, sitting, asleep, all clothes; without a file what the app has
node tools/xj.mjs types               TypeScript over client/
node tools/xj.mjs guide [--write]     do AGENTS.md, docs/ai and the skill still name things that exist?
node tools/xj.mjs rules [branch]      your change against that branch (origin/main): copies, shapes written in code, new packages
node tools/xj.mjs check               guide + types + build; run it before you hand anything over`;

const argv = process.argv.slice(2);
const flags = {};
const words = [];
for (let i = 0; i < argv.length; i++) argv[i].startsWith("--") ? (flags[argv[i].slice(2)] = argv[++i]) : words.push(argv[i]);
const [what = "help", ...rest] = words;

function packages() {
  const need = createRequire(path.join(TOOLS, "x.js"));
  const wanted = JSON.parse(fs.readFileSync(path.join(TOOLS, "package.json"), "utf8")).dependencies;
  const missing = Object.keys(wanted).filter((n) => !fs.existsSync(path.join(TOOLS, "node_modules", n, "package.json")));
  if (!missing.length) return void need;
  console.log(`first run: npm fetches ${missing.length} packages into tools/node_modules`);
  const r = spawnSync("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: TOOLS, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status) process.exit(1);
}
const play = async (name, args) => spawnSync(process.execPath, [await buildCheck(name), ...args], { stdio: "inherit" }).status ?? 1;
const list = (title, faults) => {
  console.log(faults.length ? `${title}: ${faults.length} problems\n${faults.slice(0, 40).map((f) => `  ${f}`).join("\n")}` : `${title}: fine`);
  return faults.length ? 1 : 0;
};
const guide = async () => list("guide", (await import("./check-guide.mjs")).checkGuide({ write: "write" in flags }));
const types = async () => list("types", (await import("./lib/types.mjs")).types());
const build = async () => {
  try { const r = await buildPage(); return list(`build (${r.mb.toFixed(1)} MB, ${r.ms} ms)`, []); } catch (e) { return list("build", [e.message]); }
};

const RUN = {
  help: () => { console.log(HELP); return 0; },
  act: () => play("act", rest),
  map: () => play("map", rest),
  model: async () => list("model", (await (await import("./lib/model.mjs")).makeSmall(rest[0], rest[1], flags)).faults),
  bind: async () => list("bind", (await (await import("./lib/bind.mjs")).bind(rest[0], rest[1], flags)).faults),
  poses: async () => {
    const r = await (await import("./lib/poses.mjs")).poses(rest[0], flags);
    if (r.skipped) { console.log("no Chrome or Edge found: set XJ_BROWSER to the program"); return 2; }
    return list("poses", r.faults);
  },
  rules: async () => list("rules", (await import("./lib/rules.mjs")).rules(rest[0])),
  guide, types,
  check: async () => (await guide()) + (await types()) + (await build()),
  walk: async () => {
    const { walk, TOWN } = await import("./lib/walk.mjs");
    const r = await walk((await buildPage()).dir, rest[0] === "all" ? [...TOWN, "minds"] : rest.length ? rest : ["clinic"]);
    if (r.skipped) { console.log("no Chrome or Edge found: set XJ_BROWSER to the program"); return 2; }
    return list("walk", r.faults);
  },
  look: async () => {
    const { dir } = await buildPage();
    const r = await (await import("./lib/look.mjs")).look(dir, rest, flags);
    if (r.skipped) { console.log("no Chrome or Edge found: set XJ_BROWSER to the program, or use `try` and look yourself"); return 2; }
    return list("page", r.faults);
  },
  try: async () => {
    const { serve } = await import("./lib/page.mjs");
    let built = 0;
    const fresh = async () => {
      const t = newest();
      if (t <= built) return;
      const r = await buildPage();
      built = t;
      console.log(`built in ${r.ms} ms`);
    };
    const { dir } = await buildPage();
    built = newest();
    const port = Number(rest[0] ?? 5178);
    await serve(dir, port, fresh);
    console.log(`http://localhost:${port}   (made-up data; reload after a change; Ctrl+C ends it)`);
    return null;
  },
};
if (!RUN[what]) { console.log(`"${what}"?\n\n${HELP}`); process.exit(1); }
if (what !== "help" && what !== "guide") packages();
void ROOT;
const code = await RUN[what]();
if (code !== null) process.exit(code ? 1 : 0);
