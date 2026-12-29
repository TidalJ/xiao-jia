/* TypeScript over the client, without the errors that only come from the host's types not being here. */
import path from "node:path";
import { spawnSync } from "node:child_process";
import { TOOLS } from "./build.mjs";

/** These three talk to the server; what comes back has no type without the host's SDK. */
const TALKS_TO_HOST = /^\.\.\/client\/src\/(App|SyncPanels|WeChat)\.tsx/;
export function types() {
  const r = spawnSync(process.execPath, [path.join(TOOLS, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"], { cwd: TOOLS, encoding: "utf8" });
  const all = r.stdout.split(/\r?\n/).filter((l) => /error TS/.test(l));
  return all.filter((l) => l.startsWith("../client/") && !(TALKS_TO_HOST.test(l) && /'unknown'|implicitly has an 'any' type/.test(l))).map((l) => l.replace(/^\.\.\//, ""));
}
