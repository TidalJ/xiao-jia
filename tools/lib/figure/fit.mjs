/* Puts a generated person onto the bones of the home: first the shape is moved onto the joints, limb by limb,
   then every point learns which bones move it. The bones never change, so every movement of the game fits. */
import { at, ramp, reach, spread } from "./mesh.mjs";
import { dot, sub, unit } from "./marks.mjs";

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
/** straight pieces through given pairs [from, to], going on with the last slope outside */
const through = (pairs) => (v) => {
  let i = 1;
  while (i < pairs.length - 1 && v > pairs[i][0]) i++;
  const [[a, A], [b, B]] = [pairs[i - 1], pairs[i]];
  return A + ((v - a) / (b - a)) * (B - A);
};
const HAND = 2.25; // finger tips lie this many hand lengths below the wrist

export function fit(m, marks, d, { J, REST }) {
  const n = m.pos.length / 3,
    mid = (marks.arms[0].shoulder[0] + marks.arms[1].shoulder[0]) / 2;
  const shoulderY = (marks.arms[0].shoulder[1] + marks.arms[1].shoulder[1]) / 2,
    broad = d.shoulderX / (marks.arms[0].shoulder[0] - mid);
  const height = through([
    [0, 0],
    [0.12, 0.115],
    [marks.hip, d.hip],
    [shoulderY, d.shoulderY],
    [marks.neck, d.neck + 0.005],
    [marks.chin, d.neck + 0.03],
  ]);
  const headShift = [mid * 0.5, marks.chin - (d.neck + 0.03), marks.neckAt];

  const maps = {
    body: ([x, y, z]) => [
      (x - mid) * mix(1, broad, ramp(marks.hip, shoulderY, y) * 0.6),
      height(y),
      z - marks.neckAt * ramp(marks.hip, marks.neck, y),
    ],
    head: (p) => sub(p, headShift),
    legL: legMap(marks.legs[0], 1, height, d),
    legR: legMap(marks.legs[1], -1, height, d),
    ...Object.fromEntries(marks.arms.map((a) => [a.side > 0 ? "armL" : "armR", armMap(a, d, REST)])),
  };
  const share = regions(m, marks);
  moveSkin(m, maps, share, n);
  return { w: weigh(m, share, d, J, maps), share };
}

/** bones that move together count once: here the skin needs points to bend */
export const BENDS = [
  ["legL", "legR"],
  ["shinL", "shinR"],
  ["footL", "footR"],
  ["armL", "armR"],
  ["foreL", "foreR"],
  ["handL", "handR"],
  ["fing1L", "fing1R", "fing2L", "fing2R"],
  ["neck"],
  ["chestD"],
  ["hipsD"],
];

/* ---- where each part goes ---- */
function legMap(line, side, height, d) {
  const x = through(line.map((q) => [q.y, q.x])),
    z = through(line.map((q) => [q.y, q.z])),
    top = line.at(-1).y;
  return ([px, y, pz]) => {
    const q = Math.min(top, Math.max(0.12, y)); // the shoe hangs on the ankle, its own middle doesn't count
    return [side * d.hipX + (px - x(q)) * mix(0.92, 1, ramp(0.1, 0.2, y)), height(y), (pz - z(q)) * mix(0.94, 1, ramp(0.1, 0.2, y))];
  };
}
/** along the arm: lengths change, thickness hardly; the hand turns until the thumb is in front and the palm looks at the body */
function armMap(a, d, REST) {
  const s = a.side,
    out = unit(
      sub(
        [s, 0, 0],
        a.dir.map((v) => v * a.dir[0] * s),
      ),
    ),
    fwd = cross(a.dir, out).map((v) => v * s);
  const D = [s * Math.sin(REST), -Math.cos(REST), 0],
    O = [s * Math.cos(REST), Math.sin(REST), 0];
  const wrist = d.upper + d.fore,
    long = d.hand * HAND,
    thin = long / (a.tip - a.wrist),
    t1 = through([
      [0, 0],
      [a.wrist, wrist],
      [a.tip, wrist + long],
    ]);
  const map = (p) => {
    const q = sub(p, a.shoulder),
      t = dot(q, a.dir),
      turn = a.thumb * ramp(a.wrist * 0.15, a.wrist * 0.97, t),
      k = mix(0.94, (1 + thin) / 2, ramp(a.wrist + 0.004, a.wrist + 0.04, t));
    const u = dot(q, out),
      v = dot(q, fwd),
      U = (u * Math.cos(turn) - v * Math.sin(turn)) * k,
      V = (u * Math.sin(turn) + v * Math.cos(turn)) * k,
      T = t1(t);
    return [s * d.shoulderX + D[0] * T + O[0] * U, d.shoulderY + D[1] * T + O[1] * U, V];
  };
  map.local = (p) => {
    const q = sub(p, [s * d.shoulderX, d.shoulderY, 0]);
    return { t: dot(q, D), u: dot(q, O), z: q[2] };
  };
  return map;
}

/* ---- which part a point belongs to: numbers from 0 to 1 that run into each other on the skin ---- */
function regions(m, marks) {
  const n = m.pos.length / 3,
    share = {},
    ids = [...Array(n).keys()],
    collar = marks.neck + (marks.chin - marks.neck) * 0.5;
  const top = ids.reduce((b, i) => (m.pos[i * 3 + 1] > m.pos[b * 3 + 1] ? i : b), 0);
  // the head is everything above the throat, with the hair that hangs lower but is not grown onto the shoulders
  const head = reach(m, top, (x, y, z) => y < collar && Math.hypot(x, z - marks.neckAt) < 0.085);
  const low = ids.reduce((b, i) => (head[i] ? Math.min(b, m.pos[i * 3 + 1]) : b), 9);
  if (low < marks.neck - 0.2) {
    marks.faults.push("the hair is grown onto the shoulders: the head is cut straight at the throat");
    for (const i of ids) head[i] = m.pos[i * 3 + 1] > collar ? 1 : 0;
  }
  share.head = Float32Array.from(head);
  for (const a of marks.arms) {
    const t = (p) => dot(sub(p, a.shoulder), a.dir),
      tip = ids
        .filter((i) => m.pos[i * 3] * a.side > 0.1 && !head[i] && near(at(m, i), a))
        .reduce((b, i) => (t(at(m, i)) > t(at(m, b)) ? i : b));
    const core = reach(m, tip, (...p) => t(p) < a.pit + 0.005 || p[1] < marks.hip - 0.04),
      w = Float32Array.from(core);
    const free = ids.filter((i) => {
      const p = at(m, i);
      return !core[i] && !head[i] && t(p) > -0.055 && p[0] * a.side > 0 && Math.hypot(...sub(p, a.shoulder)) < 0.17;
    });
    share[a.side > 0 ? "armL" : "armR"] = spread(m, w, free, 500);
  }
  const mid = (marks.arms[0].shoulder[0] + marks.arms[1].shoulder[0]) / 2,
    legs = ids.map((i) => (1 - ramp(marks.crotch - 0.03, marks.hip + 0.03, m.pos[i * 3 + 1])) * (1 - share.armL[i]) * (1 - share.armR[i]));
  const left = ids.map((i) => ramp(-0.02, 0.02, m.pos[i * 3] - mid));
  share.legL = Float32Array.from(legs, (v, i) => v * left[i]);
  share.legR = Float32Array.from(legs, (v, i) => v * (1 - left[i]));
  return share;
}
const near = (p, a) => {
  const q = sub(p, a.shoulder),
    t = dot(q, a.dir);
  return (
    Math.hypot(
      ...sub(
        q,
        a.dir.map((v) => v * t),
      ),
    ) < 0.12 && t < a.tip + 0.01
  );
};

/** moves points and their normals; where two parts meet both have their say */
function moveSkin(m, maps, share, n) {
  const keys = ["armL", "armR", "legL", "legR", "head"],
    e = 0.002;
  for (let i = 0; i < n; i++) {
    const p = at(m, i),
      nor = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]];
    const go = (q) => {
      let rest = 1;
      const o = [0, 0, 0],
        add = (f, k) => {
          const r = f(q);
          for (let c = 0; c < 3; c++) o[c] += r[c] * k;
        };
      for (const key of keys) {
        const k = Math.min(rest, share[key][i]);
        if (k > 0) {
          add(maps[key], k);
          rest -= k;
        }
      }
      if (rest > 0) add(maps.body, rest);
      return o;
    };
    const side = unit(cross(nor, Math.abs(nor[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      up = cross(nor, side),
      P = go(p);
    const a = sub(go(p.map((v, c) => v + side[c] * e)), P),
      b = sub(go(p.map((v, c) => v + up[c] * e)), P);
    m.pos.set(P, i * 3);
    m.nor.set(unit(cross(a, b)), i * 3);
  }
}

/* ---- which bones move a point (the same rules as skinTop, skinLeg and skinHand in the app, for any thickness) ---- */
function weigh(m, share, d, J, maps) {
  const n = m.pos.length / 3,
    w = Array.from({ length: Object.keys(J).length }, () => new Float32Array(n)),
    rigid = [];
  for (let i = 0; i < n; i++) {
    const p = at(m, i),
      [x, y, z] = p,
      put = (joint, v) => {
        w[J[joint]][i] += v;
      };
    if (share.head[i]) {
      put("head", 1);
      rigid.push(i);
      continue;
    }
    let rest = 1;
    for (const s of ["L", "R"]) {
      const a = share[`arm${s}`][i];
      if (a > 0) {
        armBones(put, s, a, maps[`arm${s}`].local(p), d);
        rest -= a;
      }
    }
    const leg = rest * (1 - ramp(d.hip - 0.06, d.hip + 0.05, y + Math.max(0, z) * 0.35)),
      body = rest - leg,
      l = ramp(-0.025, 0.025, x);
    for (const [s, k] of [
      ["L", leg * l],
      ["R", leg * (1 - l)],
    ]) {
      const shin = 1 - ramp(d.knee - 0.055, d.knee + 0.055, y),
        foot = 1 - ramp(d.ankle + 0.015, d.ankle + 0.05, y),
        toe = foot * ramp(0.06, 0.11, z);
      put(`leg${s}`, k * (1 - shin));
      put(`shin${s}`, k * shin * (1 - foot));
      put(`foot${s}`, k * shin * (foot - toe));
      put(`toe${s}`, k * shin * toe);
    }
    const chest = ramp(d.waist, d.chest + 0.03, y),
      hips = 1 - ramp(d.hip - 0.02, d.waist + 0.01, y);
    const neck = ramp(d.neck - 0.03, d.neck + 0.006, y) * (1 - ramp(0.055, 0.1, Math.hypot(x, z))),
      head = ramp(d.neck + 0.004, d.neck + 0.016, y) * neck;
    put("neck", body * (neck - head));
    put("head", body * head);
    put("chestD", body * (1 - neck) * chest);
    put("hipsD", body * (1 - neck) * hips);
    put("spineD", body * (1 - neck) * Math.max(0, 1 - chest - hips));
  }
  const soft = [...Array(n).keys()].filter(
    (i) => !share.head[i] && w[J.head][i] < 0.01 && w[J.toeL][i] + w[J.toeR][i] === 0 && [..."LR"].every((s) => w[J[`hand${s}`]][i] < 0.5),
  );
  for (const one of w) if (one.some((v) => v > 0)) spread(m, one, soft, 6);
  return w;
}
function armBones(put, s, a, { t, u, z }, d) {
  const h = d.hand,
    down = t - d.upper - d.fore,
    side = s === "L" ? 1 : -1;
  void side;
  void u;
  const fore = ramp(d.upper - 0.05, d.upper + 0.05, t),
    hand = ramp(-0.004, 0.026, down); // the cuff stays with the sleeve
  const thumb = ramp(h * 0.55, h * 0.8, z) * ramp(h * 0.25, h * 0.6, down) * (1 - ramp(h * 1.5, h * 1.75, down));
  const f1 = ramp(h * 0.95, h * 1.45, down),
    f2 = ramp(h * 1.65, h * 2.0, down);
  put(`arm${s}`, a * (1 - fore));
  put(`fore${s}`, a * fore * (1 - hand));
  put(`thumb${s}`, a * hand * thumb);
  put(`hand${s}`, a * hand * (1 - thumb) * (1 - f1));
  put(`fing1${s}`, a * hand * (1 - thumb) * f1 * (1 - f2));
  put(`fing2${s}`, a * hand * (1 - thumb) * f1 * f2);
}
