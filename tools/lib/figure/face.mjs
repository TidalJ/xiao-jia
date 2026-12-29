/* The face is only painted on, so closed eyes are made here: finds the eyes in the picture and lays a lid over each. */
import { at } from "./mesh.mjs";

const PX = 0.0015,
  WIDE = 0.24,
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

/** What a camera straight in front of the head sees: depth and colour for every 1.5 mm. */
function fromFront(m, head, y0, y1) {
  const w = Math.round((WIDE * 2) / PX),
    h = Math.round((y1 - y0) / PX),
    z = new Float32Array(w * h).fill(-9),
    rgb = new Uint8Array(w * h * 3),
    { size, rgb: tex } = m.pixels;
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    if (!head[t[0]]) continue;
    const p = t.map((v) => {
      const [x, y, d] = at(m, v);
      return [(x + WIDE) / PX, (y - y0) / PX, d];
    });
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (area <= 0) continue;
    const lo = (k, max) => Math.max(0, Math.ceil(Math.min(p[0][k], p[1][k], p[2][k]))),
      hi = (k, max) => Math.min(max - 1, Math.floor(Math.max(p[0][k], p[1][k], p[2][k])));
    for (let y = lo(1); y <= hi(1, h); y++)
      for (let x = lo(0); x <= hi(0, w); x++) {
        const b = ((p[2][0] - x) * (p[0][1] - y) - (p[0][0] - x) * (p[2][1] - y)) / area,
          c = ((p[0][0] - x) * (p[1][1] - y) - (p[1][0] - x) * (p[0][1] - y)) / area,
          a = 1 - b - c;
        if (a < 0 || b < 0 || c < 0) continue;
        const d = a * p[0][2] + b * p[1][2] + c * p[2][2],
          o = y * w + x;
        if (d <= z[o]) continue;
        z[o] = d;
        const uv = [0, 1].map((k) => a * m.uv[t[0] * 2 + k] + b * m.uv[t[1] * 2 + k] + c * m.uv[t[2] * 2 + k]),
          q = (Math.min(size - 1, Math.floor(uv[1] * size)) * size + Math.min(size - 1, Math.floor(uv[0] * size))) * 3;
        rgb.set(tex.subarray(q, q + 3), o * 3);
      }
  }
  const pixel = (x, y) => Math.round((y - y0) / PX) * w + Math.round((x + WIDE) / PX);
  return {
    w,
    h,
    y0,
    z,
    rgb,
    colour: (o) => [rgb[o * 3], rgb[o * 3 + 1], rgb[o * 3 + 2]],
    pixel,
    spot: (o) => [(o % w) * PX - WIDE, Math.floor(o / w) * PX + y0],
  };
}

/** the colour of the cloth over the belly: a bump under it has to wear the same */
export function clothOf(m, d) {
  const { size, rgb } = m.pixels,
    got = [[], [], []];
  for (let i = 0; i < m.pos.length / 3; i++) {
    const [x, y, z] = at(m, i);
    if (Math.abs(x) > 0.07 || y < d.waist - 0.03 || y > d.chest || z < 0.05) continue;
    const o = (Math.min(size - 1, Math.floor(m.uv[i * 2 + 1] * size)) * size + Math.min(size - 1, Math.floor(m.uv[i * 2] * size))) * 3;
    got.forEach((c, k) => c.push(rgb[o + k]));
  }
  return got[0].length ? got.map(median) : [200, 200, 200];
}
/** eyes: [{ x, y, w, h }] half sizes; skin: the colour of the cheeks; mouth: { x, y, z } */
export function findFace(m, head, chin, given = {}) {
  const v = fromFront(m, head, chin - 0.01, chin + 0.36),
    all = [...v.z.keys()].filter((o) => v.z[o] > 0),
    faults = [];
  const cheeks = all.filter((o) => {
      const [x, y] = v.spot(o);
      return Math.abs(x) < 0.09 && y > chin + 0.02 && y < chin + 0.12;
    }),
    skin = [0, 1, 2].map((k) => median(cheeks.map((o) => v.rgb[o * 3 + k])));
  const eyes = given.eyes ?? [1, -1].map((s) => eyeOf(v, all, s, chin)).filter(Boolean);
  if (eyes.length !== 2)
    faults.push('no open eyes found: give their middle and half size, --marks \'{"eyes":[{"x":0.07,"y":1.12,"w":0.03,"h":0.02}, …]}\'');
  // lips: the reddest spot under the nose
  const red = (o) => {
      const [r, g, b] = v.colour(o);
      return r - (g + b) / 2;
    },
    lips = all.filter((o) => {
      const [x, y] = v.spot(o);
      return Math.abs(x) < 0.03 && y > chin + 0.02 && y < chin + 0.085;
    });
  const most = Math.max(...lips.map(red)),
    limit = most - (most - median(lips.map(red))) * 0.4,
    mid = lips.filter((o) => red(o) > limit).map((o) => v.spot(o));
  const mouth = given.mouth ?? { x: median(mid.map((q) => q[0])), y: median(mid.map((q) => q[1])) };
  mouth.z = v.z[v.pixel(mouth.x, mouth.y)];
  return { eyes, mouth, skin, view: v, faults };
}
/** the white of an eye and everything dark that touches it */
function eyeOf(v, all, side, chin) {
  const light = (o) => {
      const [r, g, b] = v.colour(o);
      return Math.min(r, g, b) > 165 && r - b < 48;
    },
    dark = (o) => {
      const [r, g, b] = v.colour(o);
      return (r + g + b) / 3 < 105;
    };
  const seen = new Set();
  let best = null;
  for (const o of all) {
    const [x, y] = v.spot(o);
    if (seen.has(o) || x * side < 0.02 || Math.abs(x) > 0.15 || y < chin + 0.07 || y > chin + 0.24 || !light(o)) continue;
    const got = [],
      todo = [o];
    seen.add(o);
    while (todo.length) {
      const q = todo.pop(),
        [qx, qy] = v.spot(q);
      got.push([qx, qy, light(q)]);
      for (const n of [q + 1, q - 1, q + v.w, q - v.w])
        if (!seen.has(n) && Math.hypot(v.spot(n)[0] - x, (v.spot(n)[1] - y) * 1.4) < 0.075 && (light(n) || dark(n))) {
          seen.add(n);
          todo.push(n);
        }
    }
    if (got.filter((q) => q[2]).length > (best?.filter((q) => q[2]).length ?? 40)) best = got;
  }
  if (!best) return null;
  const x = best.map((q) => q[0]),
    y = best.map((q) => q[1]),
    mid = (a) => (Math.min(...a) + Math.max(...a)) / 2,
    half = (a) => (Math.max(...a) - Math.min(...a)) / 2;
  return { x: mid(x), y: mid(y), w: half(x), h: half(y) };
}

/** A lid over each eye: a little dome in the colour of the skin around it, with a line of lashes low on it. */
export function makeLids({ eyes, skin, view: v }) {
  const out = { pos: [], nor: [], col: [], idx: [] },
    U = 22,
    V = 11,
    linear = (c) => (c / 255) ** 2.2;
  for (const e of eyes) {
    const W = e.w + 0.006,
      H = e.h + 0.005,
      around = [],
      tone = [];
    for (let a = 0; a < 6.28; a += 0.2)
      for (const r of [1.12, 1.3]) {
        const o = v.pixel(e.x + Math.cos(a) * W * r, e.y + Math.sin(a) * H * r),
          c = v.colour(o);
        if (dist(c, skin) < 60) {
          around.push([Math.cos(a) * r, Math.sin(a) * r, v.z[o]]);
          tone.push(c);
        }
      }
    const [k0, k1, k2] = plane(around),
      base = [0, 1, 2].map((k) => median(tone.map((c) => c[k]))),
      first = out.pos.length / 3;
    // the lid has to lie over the ball of the eye wherever that stands out
    let up = 0.002;
    for (let a = -0.9; a <= 0.9; a += 0.1)
      for (let b = -0.9; b <= 0.9; b += 0.1)
        if (a * a + b * b < 0.8)
          up = Math.max(
            up,
            (Math.min(v.z[v.pixel(e.x + a * W, e.y + b * H)], k0 + k1 * a + k2 * b + 0.012) - k0 - k1 * a - k2 * b + 0.0012) /
              Math.sqrt(1 - a * a - b * b),
          );
    for (let j = 0; j <= V; j++)
      for (let i = 0; i <= U; i++) {
        const r = j / V,
          t = (i / U) * Math.PI * 2,
          a = Math.cos(t) * r,
          b = Math.sin(t) * r,
          dome = Math.sqrt(Math.max(0, 1 - r * r)),
          line = Math.abs(b + 0.42 - a * a * 0.42),
          lash = line < 0.1 && Math.abs(a) < 0.92 ? 0.2 : 1 - 0.12 * dome;
        out.pos.push(e.x + a * W, e.y + b * H, k0 + k1 * a + k2 * b + up * dome - 0.0004 * r);
        const n = [(a * up) / W, (b * up) / H, 1],
          l = Math.hypot(...n);
        out.nor.push(...n.map((q) => q / l));
        out.col.push(...base.map((c, k) => linear(c) * (lash === 0.2 ? [0.16, 0.1, 0.09][k] : lash)));
        if (i < U && j < V) {
          const q = first + j * (U + 1) + i;
          out.idx.push(q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2);
        }
      }
  }
  return { ...out, idx: Uint16Array.from(out.idx) };
}
/** A sheet mask that fits this face: the face seen from the front without the glasses, 4 mm further out, with holes. */
export function makeMask({ eyes, mouth, view: v }, chin) {
  const out = { pos: [], nor: [], idx: [] },
    U = 44,
    V = 15,
    top = eyes[0].y + 0.058,
    cy = (top + chin + 0.014) / 2,
    B = (top - chin - 0.014) / 2,
    A = Math.min(0.125, Math.abs(eyes[0].x) + eyes[0].w + 0.018);
  const z = smooth(v, 5),
    holes = [
      ...eyes.map((e) => [e.x, e.y, e.w + 0.009, e.h + 0.011]),
      [mouth.x, mouth.y, 0.034, 0.017],
      [0, (eyes[0].y + mouth.y) / 2 - 0.012, 0.012, 0.008],
    ];
  const inside = (x, y) => holes.find(([hx, hy, a, b]) => ((x - hx) / a) ** 2 + ((y - hy) / b) ** 2 < 0.98);
  for (let j = 0; j <= V; j++)
    for (let i = 0; i <= U; i++) {
      const t = (i / U) * Math.PI * 2,
        r = j / V;
      let x = Math.cos(t) * r * A,
        y = cy + Math.sin(t) * r * B;
      const h = inside(x, y),
        k = h ? Math.sqrt(((x - h[0]) / h[2]) ** 2 + ((y - h[1]) / h[3]) ** 2) : 1;
      if (h && k > 0.45) {
        x = h[0] + (x - h[0]) / k;
        y = h[1] + (y - h[1]) / k;
      } // onto the edge of the hole
      const Z = (a, b) => z[v.pixel(a, b)],
        e = 0.006,
        n = [Z(x - e, y) - Z(x + e, y), Z(x, y - e) - Z(x, y + e), 2 * e],
        l = Math.hypot(...n);
      out.pos.push(x, y, Z(x, y) + 0.004 * (1 - r ** 6) + 0.0008);
      out.nor.push(...n.map((q) => q / l));
      if (i < U && j < V)
        for (const q of [
          [0, U + 1, 1],
          [1, U + 1, U + 2],
        ].map((c) => c.map((d) => j * (U + 1) + i + d)))
          out.idx.push(q);
    }
  const mid = (q, k) => q.reduce((s, i) => s + out.pos[i * 3 + k], 0) / 3;
  return { ...out, idx: Uint16Array.from(out.idx.filter((q) => !inside(mid(q, 0), mid(q, 1))).flat()) };
}
/** Points that move when she smiles or raises her brows: [number, corner of the mouth, inner end of a brow, brow]. Glasses stay where they are. */
export function softPoints(m, points, { eyes, mouth, view: v }) {
  const z = smooth(v, 5),
    bell = (x, y, a, b) => Math.exp(-((x / a) ** 2) - (y / b) ** 2),
    out = [];
  points.forEach((p, i) => {
    const [x, y, d] = at(m, p),
      o = v.pixel(x, y);
    if (d < 0.08 || !(o >= 0 && o < z.length) || Math.abs(d - z[o]) > 0.006) return;
    const e = eyes.find((q) => q.x * x > 0) ?? eyes[0],
      over = y - e.y - e.h,
      corner = bell(Math.abs(x - mouth.x) - 0.03, y - mouth.y, 0.02, 0.018);
    const brow = over > 0.006 ? bell(x - e.x, over - 0.026, 0.05, 0.016) : 0,
      inner = brow * bell(Math.abs(x) - Math.abs(e.x) * 0.55, 0, 0.022, 1);
    if (corner + brow > 0.04) out.push([i, corner, inner, brow].map((q) => +q.toFixed(2)));
  });
  return out;
}
/** the depths without anything thinner than `r` pixels on both sides (glasses), then a little blurred */
function smooth(v, r) {
  const pass = (z, f) =>
    [1, v.w].reduce(
      (q, step) =>
        q.map((_, o) => {
          let s = q[o];
          for (let k = -r; k <= r; k++) {
            const d = q[o + k * step];
            if (d > 0) s = s > 0 ? f(s, d) : d;
          }
          return s;
        }),
      z,
    );
  return pass(pass(v.z, Math.min), Math.max);
}
/** z = a + b x + c y through the points, thrice, each time without what stands far in front (glasses, hair) */
function plane(p) {
  let use = p,
    k = [median(p.map((q) => q[2])), 0, 0];
  for (let turn = 0; turn < 3; turn++) {
    use = p.filter((q) => Math.abs(q[2] - k[0] - k[1] * q[0] - k[2] * q[1]) < 0.02 / (turn + 1));
    if (use.length < 6) return k;
    const S = (f) => use.reduce((s, q) => s + f(q), 0),
      n = use.length,
      x = S((q) => q[0]) / n,
      y = S((q) => q[1]) / n,
      z = S((q) => q[2]) / n;
    const xx = S((q) => (q[0] - x) ** 2),
      yy = S((q) => (q[1] - y) ** 2),
      xy = S((q) => (q[0] - x) * (q[1] - y)),
      xz = S((q) => (q[0] - x) * (q[2] - z)),
      yz = S((q) => (q[1] - y) * (q[2] - z)),
      det = xx * yy - xy * xy || 1;
    const b = (xz * yy - yz * xy) / det,
      c = (yz * xx - xz * xy) / det;
    k = [z - b * x - c * y, b, c];
  }
  return k;
}
