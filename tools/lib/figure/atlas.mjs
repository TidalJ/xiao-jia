/* Generators scatter hundreds of scraps of hair, skin and cloth over the texture. Seen from far away neighbours run into each other
   and light lines show in dark hair. Here the scraps are laid out again by colour, plain ones smaller, eyes and lips large. */
const GAP = 3,
  KINDS = 7;
const luma = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

/** new places for all scraps: changes m.uv and returns repacked baseColor + optional normal/MR raw RGB buffers */
export function sortTexture(m, size) {
  const from = m.pixels,
    list = scraps(m, from);
  kinds(list);
  let scale = size / from.size,
    spots;
  while (!(spots = shelves(list, scale, size))) scale *= 0.97;
  const rgb = new Uint8Array(size * size * 3),
    full = new Uint8Array(size * size);
  spots.forEach((s) => ground(s, rgb, size));
  spots.forEach((s) => paint(m, from, s, rgb, full, size));
  grow(rgb, full, size);

  const repack = (src, fillRgb, isNormal) => {
    if (!src) return null;
    const out = new Uint8Array(size * size * 3),
      mask = new Uint8Array(size * size);
    for (let i = 0; i < size * size; i++) out.set(fillRgb, i * 3);
    spots.forEach((s) => paint(m, src, s, out, mask, size, isNormal));
    grow(out, mask, size);
    return out;
  };
  m.repackedNormal = repack(m.normalPixels, [128, 128, 255], true);
  m.repackedMr = repack(m.mrPixels, [0, 204, 0], false);

  for (const s of spots)
    for (const v of s.points) {
      const [x, y] = s.to(m.uv[v * 2] * from.size, m.uv[v * 2 + 1] * from.size);
      m.uv[v * 2] = x / size;
      m.uv[v * 2 + 1] = y / size;
    }
  return rgb;
}

/** pieces of skin that hang together in the picture, with their box, mean colour and how much is drawn on them */
function scraps(m, { size, rgb }) {
  const up = new Map(),
    root = (v) => {
      while (up.get(v) !== v) {
        up.set(v, up.get(up.get(v)));
        v = up.get(v);
      }
      return v;
    };
  for (const v of m.idx) up.set(v, v);
  for (let i = 0; i < m.idx.length; i += 3) for (const k of [1, 2]) up.set(root(m.idx[i + k]), root(m.idx[i]));
  const all = new Map();
  for (let i = 0; i < m.idx.length; i += 3) {
    const r = root(m.idx[i]),
      s = all.get(r) ?? { tris: [], points: new Set(), box: [1e9, 1e9, -1e9, -1e9], sum: [0, 0, 0], square: 0, n: 0 },
      t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]],
      c = [0, 0];
    all.set(r, s);
    s.tris.push(t);
    for (const v of t) {
      s.points.add(v);
      [0, 1].forEach((k) => {
        const q = m.uv[v * 2 + k] * size;
        c[k] += q / 3;
        s.box[k] = Math.min(s.box[k], q);
        s.box[k + 2] = Math.max(s.box[k + 2], q);
      });
    }
    const o = (Math.min(size - 1, Math.floor(c[1])) * size + Math.min(size - 1, Math.floor(c[0]))) * 3,
      q = [rgb[o], rgb[o + 1], rgb[o + 2]];
    s.n++;
    s.square += luma(q) ** 2;
    q.forEach((v, k) => {
      s.sum[k] += v;
    });
  }
  return [...all.values()].map((s) => {
    const mean = s.sum.map((v) => v / s.n),
      rough = Math.sqrt(Math.max(0, s.square / s.n - luma(mean) ** 2));
    return { ...s, mean, size: rough > 28 ? 1.25 : rough > 12 ? 0.9 : 0.62 };
  });
}
/** a handful of colours that stand for all (k-means); every scrap gets the nearest, dark to light */
function kinds(list) {
  const weight = (s) => s.tris.length,
    far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2,
    nearest = (c, mids) => mids.reduce((b, q, i) => (far(c, q) < far(c, mids[b]) ? i : b), 0);
  let mids = [list.reduce((a, b) => (weight(a) > weight(b) ? a : b)).mean];
  while (mids.length < KINDS)
    mids.push(
      list.reduce((a, b) =>
        Math.min(...mids.map((q) => far(a.mean, q))) * weight(a) > Math.min(...mids.map((q) => far(b.mean, q))) * weight(b) ? a : b,
      ).mean,
    );
  for (let turn = 0; turn < 12; turn++)
    mids = mids.map((old, i) => {
      const mine = list.filter((s) => nearest(s.mean, mids) === i),
        n = mine.reduce((s, q) => s + weight(q), 0);
      return n ? [0, 1, 2].map((k) => mine.reduce((s, q) => s + q.mean[k] * weight(q), 0) / n) : old;
    });
  const order = mids
    .map((c, i) => [luma(c), i])
    .sort((a, b) => a[0] - b[0])
    .map((q) => q[1]);
  for (const s of list) s.kind = order.indexOf(nearest(s.mean, mids));
}
/** rows of scraps, lying on their long side, one colour after the other; null when they don't fit */
function shelves(list, scale, size) {
  const items = list
    .map((s) => {
      const k = s.size * scale,
        w = (s.box[2] - s.box[0]) * k,
        h = (s.box[3] - s.box[1]) * k,
        turned = h > w;
      return { ...s, k, turned, w: Math.ceil(turned ? h : w) + GAP * 2, h: Math.ceil(turned ? w : h) + GAP * 2 };
    })
    .sort((a, b) => a.kind - b.kind || b.h - a.h);
  let x = 0,
    y = 0,
    row = [];
  const close = () => {
    const high = Math.max(...row.map((q) => q.h));
    row.forEach((q) => {
      q.row = high;
    });
    row.at(-1).last = true;
    y += high;
    x = 0;
    row = [];
  };
  for (const s of items) {
    if (s.w > size) return null;
    if (x + s.w > size) close();
    Object.assign(s, { x, y });
    x += s.w;
    row.push(s);
    s.to = (u, v) => {
      const a = (u - s.box[0]) * s.k,
        b = (v - s.box[1]) * s.k;
      return [s.x + GAP + (s.turned ? b : a), s.y + GAP + (s.turned ? a : b)];
    };
    s.back = (px, py) => {
      const a = px - s.x - GAP,
        b = py - s.y - GAP;
      return [(s.turned ? b : a) / s.k + s.box[0], (s.turned ? a : b) / s.k + s.box[1]];
    };
  }
  close();
  return y > size ? null : items;
}
/** copies a scrap to its new place, only where triangles lie */
function paint(m, from, s, rgb, full, size, isNormal = false) {
  for (const t of s.tris) {
    const p = t.map((v) => s.to(m.uv[v * 2] * from.size, m.uv[v * 2 + 1] * from.size)),
      area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]) || 1e-9,
      slack = 0.5 / Math.sqrt(Math.abs(area));
    const lo = (k) => Math.floor(Math.min(p[0][k], p[1][k], p[2][k]) - 0.8),
      hi = (k) => Math.ceil(Math.max(p[0][k], p[1][k], p[2][k]) + 0.8);
    for (let y = Math.max(0, lo(1)); y <= Math.min(size - 1, hi(1)); y++)
      for (let x = Math.max(0, lo(0)); x <= Math.min(size - 1, hi(0)); x++) {
        const X = x + 0.5,
          Y = y + 0.5,
          b = ((p[2][0] - X) * (p[0][1] - Y) - (p[0][0] - X) * (p[2][1] - Y)) / area,
          c = ((p[0][0] - X) * (p[1][1] - Y) - (p[1][0] - X) * (p[0][1] - Y)) / area;
        if (b < -slack || c < -slack || 1 - b - c < -slack) continue;
        const o = y * size + x,
          q = mix(from, ...s.back(X, Y), 0.5 / s.k);
        full[o] = 1;
        if (isNormal && s.turned) {
          rgb[o * 3] = q[1];
          rgb[o * 3 + 1] = q[0];
          rgb[o * 3 + 2] = q[2];
        } else {
          for (let k = 0; k < 3; k++) rgb[o * 3 + k] = q[k];
        }
      }
  }
}
/** mean colour of a small square of the old picture */
function mix({ size, rgb }, u, v, r) {
  const c = [0, 0, 0],
    n = Math.max(1, Math.round(r * 2));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = Math.min(size - 1, Math.max(0, Math.floor(u + ((i + 0.5) / n - 0.5) * 2 * r))),
        y = Math.min(size - 1, Math.max(0, Math.floor(v + ((j + 0.5) / n - 0.5) * 2 * r)));
      for (let k = 0; k < 3; k++) c[k] += rgb[(y * size + x) * 3 + k] / (n * n);
    }
  return c;
}
/** the row behind a scrap in its own plain colour, so that nothing foreign shows through from afar */
function ground(s, rgb, size) {
  for (let y = s.y; y < Math.min(size, s.y + s.row); y++) for (let x = s.x; x < (s.last ? size : s.x + s.w); x++) rgb.set(s.mean, (y * size + x) * 3);
}
/** scraps get a rim of their own colours */
function grow(rgb, full, size) {
  let edge = [...full.keys()].filter((o) => full[o]);
  for (let turn = 0; turn < GAP; turn++) {
    const next = [];
    for (const o of edge)
      for (const q of [o % size ? o - 1 : -1, (o + 1) % size ? o + 1 : -1, o - size, o + size])
        if (q >= 0 && q < full.length && !full[q]) {
          full[q] = 1;
          rgb.copyWithin(q * 3, o * 3, o * 3 + 3);
          next.push(q);
        }
    edge = next;
  }
}
