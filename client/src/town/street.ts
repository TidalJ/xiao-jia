import { ALLEY, CROSSINGS, GRASS_Y, PAVE_Y, PLOT, ROAD_Y, STREETS, ALLEY_X } from "./plan";
import type { Bricks, Paint } from "./mesh";
import { rnd } from "./kit";

/* Roads, pavements with their kerbs and slabs, and the zebra crossings. */

const PAVE: Paint = "#dfcdae", SLAB: Paint = "#cdb995", KERB: Paint = "#efe6d3", ROAD: Paint = "#b3aca1", LINE: Paint = "#f4eee0";
const enum Is { Grass, Pave, Road }

export function* layStreets(b: Bricks): Generator<void, void> {
  const horizontal = STREETS.filter((s) => s.axis === "x"), vertical = STREETS.filter((s) => s.axis === "z");
  const [first, , third] = horizontal as [typeof STREETS[0], typeof STREETS[0], typeof STREETS[0]];
  /** Lanes that cross reach into each other. */
  const isRoad = (x: number, z: number) => horizontal.some((s) => z > s.b && z < s.c && x > s.from && x < s.to) || vertical.some((s) => x > s.b && x < s.c && z > first.b && z < third.c);
  const gate = (x: number, z: number) => Math.abs(x - ALLEY_X) < 1.15 && z > PLOT[3] - 0.2 && z < first.b;
  const isPave = (x: number, z: number) => horizontal.some((s) => z > s.a && z < s.d && x > s.from && x < s.to) || vertical.some((s) => x > s.a && x < s.d && z > s.from && z < s.to) || (x > ALLEY[0] && x < ALLEY[2] && z > ALLEY[1] && z < ALLEY[3]) || gate(x, z);
  const cuts = (v: number[]) => [...new Set(v)].sort((p, q) => p - q);
  const xs = cuts([...horizontal.flatMap((s) => [s.from, s.to]), ...vertical.flatMap((s) => [s.a, s.b, s.c, s.d]), ALLEY[0], ALLEY[2], ALLEY_X - 1.1,
      ALLEY_X + 1.1]);
  const zs = cuts([...horizontal.flatMap((s) => [s.a, s.b, s.c, s.d]), ...vertical.flatMap((s) => [s.from, s.to]), PLOT[3] - 0.2]);
  const kind = (i: number, j: number): Is => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= zs.length - 1) return Is.Grass;
    const x = (xs[i]! + xs[i + 1]!) / 2, z = (zs[j]! + zs[j + 1]!) / 2;
    return isRoad(x, z) ? Is.Road : isPave(x, z) ? Is.Pave : Is.Grass;
  };
  const top = (k: Is) => (k === Is.Road ? ROAD_Y : k === Is.Pave ? PAVE_Y : GRASS_Y - 0.05);
  const crossed = (x: number, z: number) => CROSSINGS.some((c) => x > c[0] - 0.01 && x < c[2] + 0.01 && z > c[1] - 0.4 && z < c[3] + 0.4);
  for (let j = 0; j < zs.length - 1; j++) {
    const z1 = zs[j]!, z2 = zs[j + 1]!;
    for (let i = 0; i < xs.length - 1; i++) {
      const k = kind(i, j);
      if (k === Is.Grass) continue;
      const x1 = xs[i]!, x2 = xs[i + 1]!, y = top(k);
      b.floor(x1, z1, x2, z2, y, k === Is.Road ? ROAD : PAVE, { rough: 0.95 });
      if (k !== Is.Pave) continue;
      // where the pavement ends: a kerb towards the road, a thin edge towards the grass
      const low = crossed((x1 + x2) / 2, z1) || crossed((x1 + x2) / 2, z2);
      for (const [a, c, n, ax] of [[z1, x1, kind(i, j - 1), "x"], [z2, x1, kind(i, j + 1), "x"], [x1, z1, kind(i - 1, j), "z"],
          [x2, z1, kind(i + 1, j), "z"]] as const) {
        if (n === Is.Pave) continue;
        const long = ax === "x" ? x2 - x1 : z2 - z1, w = n === Is.Road ? 0.2 : 0.12, up = n === Is.Road && !low ? 0.03 : 0.004;
        // top, and the side towards the road
        const y1 = up, y0 = GRASS_Y - 0.03, h = w / 2;
        if (ax === "x") { b.floor(c, a - h, c + long, a + h, y1, KERB);
          b.face([[c, y0, a + h], [c + long, y0, a + h], [c + long, y1, a + h], [c, y1, a + h]], KERB);
          b.face([[c + long, y0, a - h], [c, y0, a - h], [c, y1, a - h], [c + long, y1, a - h]], KERB); }
        else { b.floor(a - h, c, a + h, c + long, y1, KERB);
          b.face([[a + h, y0, c + long], [a + h, y0, c], [a + h, y1, c], [a + h, y1, c + long]], KERB);
          b.face([[a - h, y0, c], [a - h, y0, c + long], [a - h, y1, c + long], [a - h, y1, c]], KERB); }
      }
      // slabs: thin joints
      const wide = x2 - x1 >= z2 - z1, len = wide ? x2 - x1 : z2 - z1, deep = wide ? z2 - z1 : x2 - x1, n = Math.max(1, Math.round(len / 1.15)),
        q = 0.012, yy = y + 0.0035;
      if (deep > 0.6) {
        for (let m = 0; m <= n; m++) { const u = (wide ? x1 : z1) + (len * m) / n; if (wide) b.floor(u - q, z1, u + q, z2, yy, SLAB);
          else b.floor(x1, u - q, x2, u + q, yy, SLAB); }
        const mid = (wide ? z1 + z2 : x1 + x2) / 2; if (wide) b.floor(x1, mid - q, x2, mid + q, yy, SLAB); else b.floor(mid - q, z1, mid + q, z2, yy, SLAB);
        for (let m = 0; m < n; m++) if (rnd(m * 7 + x1 + z1 * 3) < 0.16) { const u = (wide ? x1 : z1) + (len * m) / n + q, v = u + len / n - 2 * q,
          s = rnd(m + z1) < 0.5; const [a, c] = s ? [wide ? z1 : x1, mid - q] : [mid + q, wide ? z2 : x2];
          if (wide) b.floor(u, a, v, c, yy - 0.0015, "#d6c29f"); else b.floor(a, u, c, v, yy - 0.0015, "#e5d6ba"); }
      }
    }
    yield;
  }
  /* lines on the road */
  const y = ROAD_Y + 0.006, near = (x: number, z: number) => crossed(x,
    z) || CROSSINGS.some((c) => Math.abs(x - (c[0] + c[2]) / 2) < 2 && z > c[1] && z < c[3]);
  for (const s of horizontal) for (let x = Math.ceil(s.from / 1.5) * 1.5; x < s.to; x += 1.5) {
    const z = (s.b + s.c) / 2; if (near(x, z) || vertical.some((v) => x > v.b - 0.8 && x < v.c + 0.8 && z > v.from - 3 && z < v.to + 3)) continue;
    b.floor(x - 0.36, z - 0.045, x + 0.36, z + 0.045, y, LINE); }
  for (const s of vertical) for (let z = first.c + 1.6; z < third.b - 1; z += 1.5) {
    const x = (s.b + s.c) / 2; if (crossed(x, z) || horizontal.some((h) => z > h.b - 0.8 && z < h.c + 0.8)) continue;
    b.floor(x - 0.045, z - 0.36, x + 0.045, z + 0.36, y, LINE); }
  for (const c of CROSSINGS) {
    const across = c[2] - c[0] > c[3] - c[1], n = Math.round((across ? c[2] - c[0] : c[3] - c[1]) / 0.62);
    if (across) for (let i = 0; i < n; i++) { const x = c[0] + ((i + 0.5) * (c[2] - c[0])) / n; b.floor(x - 0.17, c[1], x + 0.17, c[3], y, LINE); }
    else for (let i = 0; i < n; i++) {
      const z = c[1] + ((i + 0.5) * (c[3] - c[1])) / n; b.floor(c[0], z - 0.17, c[2], z + 0.17, y, LINE); } }
}
