/* Bundles the client the way the host does, with stand-ins for what only the host has. */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const TOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT = path.resolve(TOOLS, "..");
export const SRC = path.join(ROOT, "client", "src");
export const OUT = path.join(TOOLS, ".out");
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/** The private SDK is replaced by made-up data, missing recordings by silence. */
const standIns = {
  name: "stand-ins",
  setup(b) {
    b.onResolve({ filter: /^@hatch\/space-sdk\/(client|fields)$/ }, (a) => ({ path: path.join(TOOLS, "stand-in", `${a.path.split("/").pop()}.ts`) }));
    b.onResolve({ filter: /^@app\// }, (a) => b.resolve(`./${a.path.slice(5)}`, { resolveDir: SRC, kind: a.kind }));
    b.onResolve({ filter: /\.mp3$/ }, (a) => (fs.existsSync(path.resolve(a.resolveDir, a.path)) ? null : { path: a.path, namespace: "silence" }));
    b.onLoad({ filter: /.*/, namespace: "silence" }, () => ({ contents: `export default ${JSON.stringify(SILENCE)};` }));
    b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: "no-css" })); // Tailwind makes the page's css below
    b.onLoad({ filter: /.*/, namespace: "no-css" }, () => ({ contents: "" }));
    b.onLoad({ filter: /SyncPanels\.tsx$/ }, (a) => ({ contents: fs.readFileSync(a.path, "utf8").replace(' with { type: "macro" }', ""), loader: "tsx" }));
  },
};
const common = {
  bundle: true, format: "esm", target: "es2022", jsx: "automatic", logLevel: "silent",
  nodePaths: [path.join(TOOLS, "node_modules")], plugins: [standIns], loader: { ".mp3": "dataurl", ".txt": "text" }, define: { "process.env.NODE_ENV": '"production"' },
};
const esbuild = () => import("esbuild");
const readable = (e) => new Error((e.errors ?? []).map((q) => `${q.location ? `${q.location.file}:${q.location.line}:${q.location.column}: ` : ""}${q.text}`).join("\n") || e.message);

/** The page: app.js, app.css, index.html. */
export async function buildPage(dir = path.join(OUT, "page")) {
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  await (await esbuild()).build({ ...common, entryPoints: [path.join(SRC, "main.tsx")], outfile: path.join(dir, "app.js"), minify: true, format: "iife" }).catch((e) => { throw readable(e); });
  const css = path.join(TOOLS, ".out", "tailwind.css");
  fs.writeFileSync(css, `@source "${SRC.replaceAll("\\", "/")}";\n${fs.readFileSync(path.join(SRC, "theme.css"), "utf8")}`);
  const cli = path.join(TOOLS, "node_modules", "@tailwindcss", "cli", "dist", "index.mjs");
  const r = spawnSync(process.execPath, [cli, "-i", css, "-o", path.join(dir, "app.css"), "--minify"], { cwd: TOOLS, encoding: "utf8" });
  if (r.status) throw new Error(r.stderr);
  const html = fs.readFileSync(path.join(ROOT, "client", "index.html"), "utf8");
  const tag = '<script src="./src/main.tsx" type="module"></script>';
  if (!html.includes(tag)) throw new Error("client/index.html no longer loads ./src/main.tsx: fix tools/lib/build.mjs");
  fs.writeFileSync(path.join(dir, "index.html"), html.replace(tag, '<link rel="stylesheet" href="./app.css"/><script src="./app.js" defer></script>'));
  return { dir, ms: Date.now() - t0, mb: fs.statSync(path.join(dir, "app.js")).size / 1e6 };
}

/** One of the checks in tools/lib, for Node; returns the file to run. */
export async function buildCheck(name) {
  const outfile = path.join(OUT, `${name}.mjs`);
  await (await esbuild()).build({ ...common, entryPoints: [path.join(TOOLS, "lib", `${name}.ts`)], outfile, platform: "node", mainFields: ["module", "main"], external: ["node:*"] }).catch((e) => { throw readable(e); });
  return outfile;
}
/** One of the pages in tools/lib as a single script for the browser. */
export async function buildScript(name) {
  const r = await (await esbuild()).build({ ...common, entryPoints: [path.join(TOOLS, "lib", `${name}.ts`)], write: false, format: "iife" }).catch((e) => { throw readable(e); });
  return r.outputFiles[0].text;
}
/** The newest change below client/. */
export function newest(dir = path.join(ROOT, "client")) {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "dist" || e.name === "node_modules") continue;
    const f = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(f) : fs.statSync(f).mtimeMs);
  }
  return t;
}
