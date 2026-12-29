/* The real page: a small server, a browser without a window, a clock that stands where you want it. */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { TOOLS } from "./build.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
export function serve(dir, port, before) {
  const server = http.createServer(async (q, a) => {
    const name = path.normalize(decodeURIComponent(new URL(q.url, "http://x").pathname));
    const page = name === path.sep;
    try { if (page) await before?.(); } catch (e) {
      a.setHeader("content-type", "text/plain; charset=utf-8");
      return a.end(`Does not build:\n\n${e.message}`);
    }
    const f = path.join(dir, page ? "index.html" : name);
    if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f)) { a.statusCode = 404; return a.end(); }
    a.setHeader("content-type", TYPES[path.extname(f)] ?? "application/octet-stream");
    a.setHeader("cache-control", "no-store");
    a.end(fs.readFileSync(f));
  });
  return new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", () => ok(server)); });
}

/** Chrome or Edge of this computer; on Linux without one, a packed Chromium is fetched once into tools/node_modules. */
export async function launch() {
  const { chromium } = await import("playwright-core");
  const args = ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", ...(process.platform === "linux" ? ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader"] : [])];
  const tries = process.env.XJ_BROWSER ? [{ executablePath: process.env.XJ_BROWSER }] : [{ channel: "chrome" }, { channel: "msedge" }];
  for (const t of tries) try { return await chromium.launch({ ...t, args }); } catch { /* the next one */ }
  if (process.platform !== "linux" || process.arch !== "x64") return null;
  if (!fs.existsSync(path.join(TOOLS, "node_modules", "@sparticuz", "chromium"))) {
    console.log("no Chrome here: fetching @sparticuz/chromium into tools/node_modules (once)");
    spawnSync("npm", ["install", "--no-save", "--no-audit", "--no-fund", "--loglevel=error", "@sparticuz/chromium"], { cwd: TOOLS, stdio: "inherit" });
  }
  const packed = (await import("@sparticuz/chromium")).default;
  return chromium.launch({ executablePath: await packed.executablePath(), args });
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** "sat 15:00" in Adelaide, the home's own time, as a moment in the week of 4 to 10 January 2027. */
export function momentOf(text) {
  const [, day = "sat", h = "15", m = "00"] = /^\s*(?:([a-z]{3})\s*)?(?:(\d{1,2})(?::(\d\d))?)?\s*$/i.exec(text) ?? [];
  const d = DAYS.indexOf(day.toLowerCase());
  if (d < 0) throw new Error(`--at "${text}": write it like "sat 15:00"`);
  return Date.UTC(2027, 0, 4 + d, +h, +m) - 10.5 * 3600e3;
}

/** Opens the page and waits until the home is there. `walk`: they need their time to get anywhere; otherwise they are there at once. Null when this computer has no browser to use. */
export async function openPage(dir, { at = "sat 15:00", width = 411, height = 758, dpr = 1, walk = false } = {}) {
  const browser = await launch();
  if (!browser) return null;
  const server = await serve(dir, 0);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript((moment) => {
    const real = Date, from = real.now(), now = () => moment + (real.now() - from);
    window.Date = class extends real { constructor(...a) { super(...(a.length ? a : [now()])); } static now() { return now(); } };
    // what one picture costs; and nothing is painted while nobody looks, which is what takes the time without a graphics card
    const gl = WebGL2RenderingContext.prototype, sum = { calls: 0, triangles: 0, blind: true };
    window.__COST__ = sum;
    for (const [n, i] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1], ["drawArraysInstanced", 2]]) {
      const own = gl[n];
      gl[n] = function (...a) {
        if (sum.blind) return;
        if (!this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)) { sum.calls++; sum.triangles += (a[i] / 3) * (n.endsWith("Instanced") ? a[a.length - 1] : 1); }
        return own.apply(this, a);
      };
    }
  }, momentOf(at));
  await page.goto(`http://127.0.0.1:${server.address().port}/?inspect=0`);
  const upTo = Date.now() + 150000;
  while (!await page.evaluate(() => !!window.__HOME_DEBUG__?.ready)) {
    if (errors.length || Date.now() > upTo) { await browser.close(); throw new Error(`the home does not open: ${errors.join("; ") || "150 s are over"}`); }
    await page.waitForTimeout(300);
  }
  const run = (f, a) => page.evaluate(f, a);
  await run((w) => __HOME_DEBUG__.hold(true, w), walk); // no pictures in between: time passes with skip()
  /** Going to another place needs the picture loop: let it run until the place is open. */
  const ready = async () => {
    await run(() => __HOME_DEBUG__.hold(false));
    await page.waitForTimeout(500);
    await page.waitForFunction(() => __HOME_DEBUG__.ready, null, { timeout: 60000 });
    await run((w) => __HOME_DEBUG__.hold(true, w), walk);
  };
  return {
    page, errors, run, ready,
    close: async () => { await browser.close(); server.close(); },
    buttons: () => run(() => [...document.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") ?? b.innerText).trim().replace(/\s+/g, " ")).filter(Boolean)),
    /** Presses the button of that name (or the first one that begins like it). */
    press: async (name) => {
      const ok = await run((name) => {
        const n = (b) => (b.getAttribute("aria-label") ?? b.innerText).trim().replace(/\s+/g, " ");
        const all = [...document.querySelectorAll("button")], b = all.find((q) => n(q) === name) ?? all.find((q) => n(q).startsWith(name));
        b?.click();
        return Boolean(b);
      }, name);
      await page.waitForTimeout(150);
      return ok;
    },
    shut: () => run(() => document.querySelector("[data-sheet] [aria-label^='關閉']")?.click()),
    /** Lets seconds pass without drawing. */
    /** waits until the veil of the start or of a change of place has gone */
    open: () => page.waitForFunction(() => !__HOME_DEBUG__.veil, null, { timeout: 15000 }).then(() => page.waitForTimeout(450), () => {}),
    skip: async (s) => { await run((s) => __HOME_DEBUG__.skip(s), s); await page.waitForTimeout(120); },
    picture: async (file) => {
      const cost = await run(() => { __HOME_DEBUG__.draw(); Object.assign(__COST__, { blind: false, calls: 0, triangles: 0 }); __HOME_DEBUG__.draw(); return { ...__COST__ }; });
      await page.waitForTimeout(350);
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
      await page.screenshot({ path: file, timeout: 90000 });
      await run(() => { __COST__.blind = true; });
      return cost;
    },
    people: () => run(() => __HOME_DEBUG__.people()),
  };
}
