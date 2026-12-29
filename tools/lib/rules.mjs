/* Does a change keep to the rules of AGENTS.md? Compares this folder with another branch and lists what goes against them:
   shapes written in code, copies of functions that exist, too much or unreadable code, new packages, heavy models. */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import ts from "typescript";
import { ROOT, SRC } from "./build.mjs";

const MOST = { shapes: 200, place: 500, modelKB: 500, copyLetters: 160, file: 400, func: 80, app: 60, width: 160, wide: 5 };
const run = (args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
const git = (...args) => {
  const r = run(args);
  if (r.status) throw new Error(r.stderr.trim() || `git ${args[0]} did not work`);
  return r.stdout;
};
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const isCode = (f) => /\.tsx?$/.test(f) && !f.endsWith(".d.ts");
const here = (f) => path.join(ROOT, f);

/** Every named function of a file as a fingerprint that stays the same when only names of parameters and locals differ. */
function functions(file, text, long) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const add = (name, node) => {
    long?.set(name, node.getText(sf).split("\n").length);
    if (node.getText(sf).length < MOST.copyLetters) return;
    const own = new Map(), words = [];
    const declare = (n) => {
      if (ts.isIdentifier(n)) { if (!own.has(n.text)) own.set(n.text, `local${own.size}`); }
      else n.elements?.forEach((e) => e.name && declare(e.name));
    };
    const names = (n) => {
      if (ts.isParameter(n) || (ts.isVariableDeclaration(n) && n !== node)) declare(n.name);
      ts.forEachChild(n, names);
    };
    const say = (n) => {
      if (ts.isTypeNode(n) || n.kind === ts.SyntaxKind.ExportKeyword) return;
      if (n.getChildCount(sf)) { n.getChildren(sf).forEach(say); return; }
      const t = n.getText(sf);
      words.push(t === name ? "@" : ts.isIdentifier(n) && own.has(t) ? own.get(t) : t);
    };
    names(node);
    say(node);
    found.push({ name, file, print: createHash("md5").update(words.join(" ")).digest("hex") });
  };
  for (const s of sf.statements) {
    if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name) add(s.name.text, s);
    else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        const f = d.initializer;
        if (f && ts.isIdentifier(d.name) && (ts.isArrowFunction(f) || ts.isFunctionExpression(f))) add(d.name.text, d);
      }
    }
  }
  return found;
}

export function rules(base = "origin/main") {
  const from = git("merge-base", base, "HEAD").trim(), faults = [];
  const before = (f) => { const r = run(["show", `${from}:${f}`]); return r.status ? null : r.stdout; };
  const lines = (f) => fs.readFileSync(here(f), "utf8").split("\n").length;
  const changed = git("diff", "--numstat", "--no-renames", from, "--", "client", "package.json").trim().split("\n").filter(Boolean)
    .map((l) => l.split("\t")).map(([plus, , f]) => [Number(plus) || 0, f]);
  for (const f of git("ls-files", "--others", "--exclude-standard", "--", "client").trim().split("\n").filter(Boolean)) changed.push([isCode(f) ? lines(f) : 0, f]);
  const files = changed.filter(([, f]) => fs.existsSync(here(f)));

  const gone = git("diff", "--name-only", "--diff-filter=D", "--no-renames", from).trim().split("\n").filter(Boolean);
  for (const f of gone) {
    if (/^(AGENTS|CLAUDE|REFACTOR)\.md$|^(docs\/ai|tools|\.github|\.claude)\//.test(f)) faults.push(`${f} is gone. Lost in a sync? Take the newest main first`);
  }
  if (gone.length) console.log(`note: ${gone.length} files are gone: ${gone.slice(0, 12).join(", ")}`);

  let shapes = 0;
  const where = [];
  for (const [plus, f] of files) {
    if (/\.(glb|gltf)(\.txt)?$/.test(f)) {
      const kb = Math.round((fs.statSync(here(f)).size / 1024) * (f.endsWith(".txt") ? 0.75 : 1)); // as text a third longer
      if (kb > MOST.modelKB) faults.push(`${f}: ${kb} KB, at most ${MOST.modelKB}. Make it small: node tools/xj.mjs model`);
    }
    if (!isCode(f) || !/client\/src\/parts\/(?!characters\/|icons\/|effects\/)/.test(f)) continue;
    if (!f.endsWith("/place.ts")) { shapes += plus; where.push([plus, path.posix.basename(f)]); }
    else if (plus > MOST.place) faults.push(`${f}: ${plus} new lines. Building and furniture are generated, place.ts only lays them out (docs/ai/add-model.md)`);
  }
  if (shapes > MOST.shapes) {
    const top = where.sort((a, b) => b[0] - a[0]).slice(0, 4).map(([n, f]) => `${f} +${n}`).join(", ");
    faults.push(`${shapes} new lines of shapes in parts/ (${top}). Models are generated, not written (docs/ai/add-model.md)`);
  }

  const all = new Map();
  for (const p of walk(SRC).filter(isCode)) {
    const f = path.relative(ROOT, p).split("\\").join("/");
    for (const x of functions(f, fs.readFileSync(p, "utf8"))) all.set(x.print, [...(all.get(x.print) ?? []), x]);
  }
  for (const [, f] of files.filter(([, g]) => isCode(g) && g.startsWith("client/src/"))) {
    const old = new Set(functions(f, before(f) ?? "").map((x) => x.print));
    for (const x of functions(f, fs.readFileSync(here(f), "utf8"))) {
      const twin = old.has(x.print) ? null : all.get(x.print).find((y) => y.file !== f || y.name !== x.name);
      if (twin) faults.push(`${f}: ${x.name} is a copy of ${twin.name} in ${twin.file}. Import it instead`);
    }
  }

  // code somebody can still read
  const written = files.filter(([, f]) => isCode(f) && f.startsWith("client/src/") && !/furnishMoves\.ts$|market\/seen\.ts$/.test(f));
  for (const [plus, f] of written) {
    const old = before(f), text = fs.readFileSync(here(f), "utf8"), was = new Map(), now = new Map(), known = new Set((old ?? "").split("\n"));
    functions(f, old ?? "", was);
    functions(f, text, now);
    if (!old && !f.endsWith("/place.ts") && lines(f) > MOST.file) faults.push(`${f}: a new file of ${lines(f)} lines, at most ${MOST.file}`);
    if (f.endsWith("/App.tsx") && plus > MOST.app) console.log(`note: App.tsx has ${plus} new lines. Does the new feature have its own file?`);
    for (const [name, n] of now) if (n > MOST.func && !was.has(name)) faults.push(`${f}: ${name} is ${n} lines long, at most ${MOST.func}. Split it into steps with names`);
    const wide = text.split("\n").filter((l) => l.length > MOST.width && !known.has(l)).length;
    if (wide > MOST.wide) faults.push(`${f}: ${wide} new lines are wider than ${MOST.width} letters`);
  }

  const packages = (t) => { const p = JSON.parse(t); return Object.keys({ ...p.dependencies, ...p.devDependencies }); };
  const had = new Set(packages(before("package.json") ?? "{}"));
  for (const n of packages(fs.readFileSync(here("package.json"), "utf8"))) if (had.size && !had.has(n)) faults.push(`package.json: new package ${n}`);
  return faults;
}
