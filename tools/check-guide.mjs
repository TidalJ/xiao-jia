/* Is the guide still true? Every file, name, link, label and code sample in AGENTS.md and docs/ai is looked up in the code.
   node tools/check-guide.mjs            lists what is wrong
   node tools/check-guide.mjs --write    also writes the list of parts in docs/ai/map.md anew */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, posix, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "client/src");
const read = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const slash = (f) => f.split("\\").join("/");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === ".out" ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** How long a page may be, in words: what is longer is not read. */
const LIMIT = { "AGENTS.md": 1200, other: 950 };
/** Numbers the guide mentions: page, the words around it, what it really is, how far off it may be. */
const NUMBERS = (code) => [
  ["AGENTS.md", /About ([\d,]+) lines/, Object.values(code).reduce((n, t) => n + t.split("\n").length, 0), 0.1],
  ["AGENTS.md", /go out to (\w+) places/, /export type PlaceId =([^;]+);/.exec(code["sceneTypes.ts"])?.[1].match(/"/g).length / 2, 0],
  ["docs/ai/add-movement.md", /about (\d+), and most/, /export type PersonAction =([^;]+);/.exec(code["parts/characters/types.ts"])?.[1].match(/"/g).length / 2, 0.1],
  ["docs/ai/names.md", /a person is ([\d.]+) high/, Number(/PERSON_H = ([\d.]+)/.exec(code["parts/shared/kit.ts"])?.[1]), 0],
];
const BRANCHES = new Set(["main", "muse", "duet"]);
const WORDS = { twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16 };

/** One line for a file: the first sentence of its first comment. */
function about(text, file) {
  const c = /\/\*+([\s\S]*?)\*\//.exec(text.slice(0, 3000));
  const line = (c?.[1] ?? "").replace(/\n\s*\*? ?/g, " ").replace(/\s+/g, " ").trim();
  const s = /^(.*?[.:!])(\s|$)/.exec(line)?.[1] ?? line;
  const makes = [...text.matchAll(/^export (?:function\*?|const) (build\w+)/gm)].map((m) => m[1]);
  const short = s.length > 130 ? `${s.slice(0, 128).replace(/\s\S*$/, "")} …` : s.replace(/[.:]$/, "");
  return short && !short.startsWith("//") ? short : makes.length ? makes.slice(0, 5).join(", ") : basename(file, ".ts");
}
function partsList(code) {
  const dirs = {};
  for (const f of Object.keys(code).filter((f) => f.startsWith("parts/")).sort()) (dirs[posix.dirname(f)] ??= []).push(f);
  return Object.entries(dirs).map(([d, files]) => `### \`${d}/\`\n${files.map((f) => `- \`${posix.basename(f)}\`: ${about(code[f], f).replace(/\|/g, "/")}`).join("\n")}`).join("\n\n");
}

export function checkGuide({ write = false } = {}) {
  const faults = [];
  const code = {};
  for (const f of walk(SRC)) if (/\.(tsx?|css)$/.test(f)) code[slash(relative(SRC, f))] = read(f);
  const all = Object.values(code).join("\n");
  const toolText = walk(join(ROOT, "tools")).filter((f) => /\.(mjs|ts|json)$/.test(f)).map(read).join("\n");
  const names = new Set((all + "\n" + toolText).match(/[A-Za-z_$][\w$]*/g));
  const byBase = {};
  for (const f of Object.keys(code)) (byBase[posix.basename(f)] ??= []).push(f);
  const flat = (t) => t.replace(/\s+/g, " ").trim();

  /** A file as the guide writes it → where it is, or null. */
  const locate = (page, f) => {
    const g = f.replace(/\/$/, "");
    for (const base of [ROOT, SRC, dirname(page)]) if (existsSync(join(base, g))) return join(base, g);
    const hit = byBase[posix.basename(g)];
    return hit?.length && !g.includes("/") ? join(SRC, hit[0]) : null;
  };
  const isFile = (s) => /^[\w./-]+\.(tsx?|css|md|mjs|json)$/.test(s) || /^[\w.-]+\/([\w.-]+\/?)*$/.test(s);

  const pages = ["AGENTS.md", "CLAUDE.md", ".claude/skills/xiao-jia/SKILL.md", ...readdirSync(join(ROOT, "docs/ai")).filter((f) => f.endsWith(".md")).map((f) => `docs/ai/${f}`)];

  // the list of parts
  const mapFile = join(ROOT, "docs/ai/map.md");
  const START = "<!-- written by the tool: start -->", END = "<!-- written by the tool: end -->";
  let map = read(mapFile);
  const list = `${START}\n${partsList(code)}\n${END}`;
  const old = map.slice(map.indexOf(START), map.indexOf(END) + END.length);
  if (old !== list) {
    if (write) writeFileSync(mapFile, (map = map.replace(old, () => list)));
    else faults.push("docs/ai/map.md: the list of parts is out of date; run  node tools/xj.mjs guide --write");
  }
  for (const f of Object.keys(code)) if (!f.includes("/") && !map.includes(`\`${f}\``)) faults.push(`docs/ai/map.md: ${f} is missing`);

  for (const p of pages) {
    const page = join(ROOT, p);
    const text = p === "docs/ai/map.md" ? read(page).replace(/<!-- written by the tool: start -->[\s\S]*/, "") : read(page);
    const words = text.split(/\s+/).length, limit = LIMIT[p] ?? LIMIT.other;
    if (words > limit) faults.push(`${p}: ${words} words, at most ${limit}. Take something old out.`);
    const lineOf = (i) => text.slice(0, i).split("\n").length;

    // code samples
    for (const m of text.matchAll(/```ts from=(\S+)\n([\s\S]*?)```/g)) {
      const f = code[m[1]];
      if (!f) faults.push(`${p}:${lineOf(m.index)}: the sample is from ${m[1]}, which is gone`);
      else if (!flat(f).includes(flat(m[2]))) faults.push(`${p}:${lineOf(m.index)}: the sample is no longer in ${m[1]} as written here`);
    }
    // commands: the act and the labels they press must exist
    for (const m of text.matchAll(/xj\.mjs act '?([\w-]+)\/([^\s'<`]+)/g)) {
      const [, kind, what] = m;
      const ok = kind === "item" ? new RegExp(`id: "${what.split(".")[0]}"`).test(code["furnishTable.ts"]) : kind === "doing" ? true
        : kind === "solo" ? new RegExp(`\\b${what}: \\{`).test(code["scenes.ts"]) : new RegExp(`\\n  ${kind}: \\[[\\s\\S]*?row\\("${what}"[\\s\\S]*?\\n  \\],`).test(code["placeActs.ts"]);
      if (!ok) faults.push(`${p}:${lineOf(m.index)}: there is no act ${kind}/${what}`);
    }
    for (const m of text.matchAll(/"([^"\n<]*\p{Script=Han}[^"\n<]*?)(?:@\d+)?"/gu)) {
      if (!/xj\.mjs look/.test(text.split("\n")[lineOf(m.index) - 1])) continue;
      for (const label of m[1].split(">")) if (!all.includes(label)) faults.push(`${p}:${lineOf(m.index)}: no button says ${label}`);
    }
    // links
    for (const m of text.matchAll(/\]\(([^)#\s]+)\)/g)) if (!/^https?:/.test(m[1]) && !existsSync(join(dirname(page), m[1]))) faults.push(`${p}:${lineOf(m.index)}: the link to ${m[1]} leads nowhere`);

    // names and files in `…`
    let inCode = false;
    text.split("\n").forEach((line, n) => {
      if (/^\s*```/.test(line)) { inCode = !inCode; return; }
      if (inCode) return;
      const at = `${p}:${n + 1}`, wrong = [], coming = /\((v\d+|coming)\)/.exec(line)?.[0];
      const ticks = [...line.matchAll(/`([^`]+)`/g)].map((m) => ({ s: m[1], from: m.index, to: m.index + m[0].length }));
      const known = ticks.map(({ s }) => {
        if (/^(node|bun|git|npm) |^--|^\W+$|[<…*]|^\d|^https?:|-$/.test(s) && !/^[a-z]\w+\(/i.test(s)) return { s, skip: true };
        if (/^@[\w-]+\//.test(s) || BRANCHES.has(s)) return { s, skip: true };
        if (isFile(s)) {
          const where = locate(page, s);
          if (!where) wrong.push(`${s} is gone`);
          return { s, file: where && slash(relative(SRC, where)), text: where && /\.(tsx?|css|mjs)$/.test(where) ? read(where) : null };
        }
        const name = /^[.]?([A-Za-z_$][\w$]*)(?=$|[\s({[.:,?=<|])/.exec(s)?.[1];
        if (/\p{Script=Han}/u.test(s) && !name) { if (!all.includes(s)) wrong.push(`${s} is nowhere in the code`); return { s }; }
        if (name && !names.has(name) && !all.includes(s)) wrong.push(`${name} is gone from the code`);
        for (const part of name ? s.slice(name.length).match(/^\.(\w+)/)?.slice(1) ?? [] : []) if (!names.has(part)) wrong.push(`${s} is gone from the code`);
        return { s, name };
      });
      // "`X` in `file`" and "`file`, `X`" are held to that very file
      const used = new Set();
      known.forEach((k, i) => {
        const next = known[i + 1], gap = next && line.slice(ticks[i].to, ticks[i + 1].from);
        const pair = k.name && next?.text && /^ (in|of|from) $/.test(gap) ? [k.name, next] : k.text && !used.has(k) && next?.name && /^[,:]? ?$/.test(gap) ? [next.name, k] : null;
        if (pair?.[1] === next) used.add(next);
        if (pair && names.has(pair[0]) && !new RegExp(`(?<![\\w$])${pair[0].replace("$", "\\$")}(?![\\w$])`).test(pair[1].text)) {
          const now = Object.keys(code).find((f) => new RegExp(`(function|const|class|type|interface) ${pair[0]}\\b`).test(code[f]));
          wrong.push(`${pair[0]} is not in ${pair[1].s}${now ? `, but in ${now}` : ""}`);
        }
      });
      if (!coming) faults.push(...wrong.map((w) => `${at}: ${w}`));
      else if (!wrong.length && known.some((k) => (k.file || k.name) && !k.skip)) faults.push(`${at}: everything here exists now; take the mark ${coming} away`);
    });
  }

  for (const [p, re, real, off] of NUMBERS(code)) {
    const said = re.exec(read(join(ROOT, p)))?.[1], n = WORDS[said] ?? Number(said?.replace(/,/g, ""));
    if (!said) faults.push(`${p}: the number for ${re} is not there any more (tools/check-guide.mjs looks for it)`);
    else if (!(Math.abs(n - real) <= real * off + 1e-9)) faults.push(`${p}: says ${said}, it is ${real}`);
  }

  // the stand-in builds with the versions of the app
  const app = JSON.parse(read(join(ROOT, "package.json"))), tools = JSON.parse(read(join(ROOT, "tools/package.json")));
  const wanted = { ...app.dependencies, ...app.devDependencies };
  for (const [k, v] of Object.entries({ ...tools.dependencies, ...tools.devDependencies })) {
    if (wanted[k] && wanted[k].replace(/^[\^~]/, "") !== v.replace(/^[\^~]/, "")) faults.push(`tools/package.json: ${k} ${v}, the app has ${wanted[k]}`);
  }
  return faults;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const faults = checkGuide({ write: process.argv.includes("--write") });
  console.log(faults.length ? faults.join("\n") : "guide: true to the code");
  process.exit(faults.length ? 1 : 0);
}
