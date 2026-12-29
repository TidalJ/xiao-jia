/* Finds the joints of a generated person who stands upright, arms and legs apart. */
import { at, cut, spans } from "./mesh.mjs";

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const middle = ([a, b]) => (a + b) / 2;
const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Everything in the units of the home; `given` overrules what was found (see docs/ai/add-model.md). */
export function findMarks(m, dims, given = {}) {
  const faults = [],
    tall = Math.max(...m.pos.filter((_, i) => i % 3 === 1)),
    size = given.height ?? dims.head + 0.21;
  for (let i = 0; i < m.pos.length; i++) m.pos[i] *= size / tall;
  const level = (y) => cut(m, (_x, q) => q - y);
  const crotch = given.crotch ?? highest(0.62, 0.25, (y) => !spans(level(y)).some(([a, b]) => a < 0 && b > 0));
  if (crotch === null) throw new Error("the legs are not apart: no gap between them (a skirt or a coat down to the knees can't walk)");
  const legs = [1, -1].map((s) => legLine(level, s, crotch));
  const neck = given.neck ?? thinnest(0.72, 1.02, (y) => front(level(y)));
  const chin = given.chin ?? highest(neck, neck + 0.12, (y) => front(level(y)) > front(level(neck)) + 0.03);
  const arms = [1, -1].map((s) => armOf(m, level, s, crotch, neck, dims, faults));
  return { size, crotch, hip: given.hip ?? crotch + 0.07, neck, neckAt: neckMiddle(depths(level(neck))), chin, legs, arms, faults };
}
/** the first height from `a` towards `b` where `ok` holds */
function highest(a, b, ok) {
  for (let i = 0; i <= 80; i++) {
    const y = a + ((b - a) * i) / 80;
    if (ok(y)) return y;
  }
  return null;
}
function thinnest(a, b, size) {
  let best = a,
    least = Infinity;
  for (let i = 0; i <= 80; i++) {
    const y = a + ((b - a) * i) / 80,
      q = size(y);
    if (q < least) {
      least = q;
      best = y;
    }
  }
  return best;
}
/** depths at which a level cut crosses the middle of the body */
const depths = (lines) => lines.filter(([a, b]) => a[0] < 0 !== b[0] < 0).map(([a, b]) => a[2] + ((b[2] - a[2]) * a[0]) / (a[0] - b[0]));
const neckMiddle = (z) => {
  const f = Math.max(...z);
  return (f + Math.max(...z.filter((v) => v < f - 0.05 && v > f - 0.18), f - 0.18)) / 2;
};
const front = (lines) => Math.max(...depths(lines));

/** The middle of a leg, and how far the shoe reaches in: [y, x, z] from the floor to the crotch. */
function legLine(level, side, crotch) {
  const line = [];
  for (let y = 0.02; y < crotch - 0.01; y += 0.02) {
    const lines = level(y).filter(([p]) => p[0] * side > 0 && Math.abs(p[0]) < 0.26),
      all = lines.flat();
    if (!all.length) continue;
    const x = all.map((p) => p[0]),
      z = all.map((p) => p[2]);
    line.push({ y, x: (Math.min(...x) + Math.max(...x)) / 2, z: (Math.min(...z) + Math.max(...z)) / 2, wide: Math.max(...x) - Math.min(...x) });
  }
  return line;
}

/** Shoulder, wrist, finger tips, thumb. The arm is what a level cut shows beside the body. */
function armOf(m, level, side, crotch, neck, dims, faults) {
  const beside = [],
    name = side > 0 ? "left" : "right";
  let pit = null;
  for (let y = neck - 0.02; y > crotch - 0.12; y -= 0.01) {
    const s = spans(level(y)).map(([a, b]) => (side > 0 ? [a, b] : [-b, -a])),
      body = s.find(([a, b]) => a <= 0 && b >= 0) ?? s.filter(([a]) => a < 0.12).at(-1);
    const arm = body && s.find(([a]) => a > body[1] && a > 0.09);
    if (arm) {
      pit ??= { y, x: (body[1] + arm[0]) / 2, body: body[1] };
      beside.push([arm, y]);
    }
  }
  if (!pit) throw new Error(`the ${name} arm lies on the body: arms must be 45 degrees away`);
  // first guess from the upper half, then the line from the middle at the armpit to the middle of the wrist
  const half = beside.slice(1, Math.ceil(beside.length * 0.55)).map(([a, y]) => [side * middle(a), y]);
  let from = [half[0][0], half[0][1], 0],
    dir = unit(sub([...half.at(-1), 0], from)),
    hand;
  const off = (p) =>
      Math.hypot(
        ...sub(
          sub(p, from),
          dir.map((v) => v * dot(sub(p, from), dir)),
        ),
      ),
    t = (p) => dot(sub(p, from), dir);
  for (let turn = 0; turn < 3; turn++) {
    const mine = (p) => p[0] * side > pit.x - 0.01 && off(p) < 0.12,
      ring = (q) => cut(m, (...p) => t(p) - q).filter(([p]) => mine(p));
    const end = () => Math.max(...points(m).filter(mine).map(t));
    const wrist = thinnest(end() - dims.hand * 3.1, end() - dims.hand * 1.7, (q) => mean(ring(q).map(([p]) => off(p))));
    hand = centre(ring(wrist));
    from = centre(ring(t([side * pit.x, pit.y, 0]) + 0.02));
    dir = unit(sub(hand, from));
  }
  // the joint sits inside the body's edge, a third of the way down from the top of the shoulder to the armpit
  const x = side * pit.body * 0.93,
    upright = spans(
      cut(m, (q) => q - x),
      (p) => p[1],
    ).find(([a, b]) => a < pit.y + 0.03 && b > pit.y + 0.03);
  const shoulder = [x, upright[1] - (upright[1] - pit.y) * 0.36, from[2]];
  dir = unit(sub(hand, shoulder));
  const along = (p) => dot(sub(p, shoulder), dir),
    wrist = along(hand),
    tip = Math.max(
      ...points(m)
        .filter((p) => p[0] * side > pit.x && Math.hypot(...sub(p, hand)) < 0.16)
        .map(along),
    );
  const lean = (Math.atan2(Math.abs(dir[0]), -dir[1]) * 180) / Math.PI;
  if (lean < 25 || lean > 75) faults.push(`the ${name} arm stands ${Math.round(lean)} degrees out, 45 is best`);
  return { side, shoulder, dir, pit: along([side * pit.x, pit.y, from[2]]), wrist, tip, thumb: thumbOf(m, shoulder, dir, wrist, tip), lean };
}
/** Which way the row of fingers runs from the little finger to the index, seen along the arm: their widest direction, on the thumb's side. */
function thumbOf(m, shoulder, dir, wrist, tip) {
  const out = unit([-dir[1] * Math.sign(dir[0]), Math.abs(dir[0]), 0]),
    long = tip - wrist,
    row = [],
    thumb = [0, 0];
  let far = 0;
  for (const p of points(m)) {
    const d = sub(p, shoulder),
      k = (dot(d, dir) - wrist) / long,
      q = [dot(d, out), d[2] - dot(d, dir) * dir[2]],
      r = Math.hypot(...q);
    if (k < 0.15 || k > 1.01 || r > 0.12) continue;
    if (k > 0.68) row.push(q);
    if (k < 0.72 && r > far) {
      far = r;
      thumb.splice(0, 2, ...q);
    }
  }
  const c = [0, 1].map((i) => mean(row.map((q) => q[i]))),
    S = (i, j) => mean(row.map((q) => (q[i] - c[i]) * (q[j] - c[j])));
  let turn = 0.5 * Math.atan2(2 * S(0, 1), S(0, 0) - S(1, 1));
  if (Math.cos(turn) * thumb[0] + Math.sin(turn) * thumb[1] < 0) turn += Math.PI;
  const byThumb = Math.atan2(thumb[1], thumb[0]);
  return Math.PI / 2 - turn * 0.7 - byThumb * 0.3; // how far the hand has to turn until the thumb is in front
}
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
const points = (m) => Array.from({ length: m.pos.length / 3 }, (_, i) => at(m, i));
const centre = (lines) => {
  const p = lines.flat(),
    lo = [0, 1, 2].map((k) => Math.min(...p.map((q) => q[k]))),
    hi = [0, 1, 2].map((k) => Math.max(...p.map((q) => q[k])));
  return lerp(lo, hi, 0.5);
};
