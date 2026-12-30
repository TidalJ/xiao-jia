/* A figure as plain numbers: reading, cutting with planes, walking over the skin. No three.js, runs in Node. */
import { MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize, prune, simplify, weld } from "@gltf-transform/functions";
import sharp from "sharp";

/** Reads a generated model, thinned out to what the search for joints needs. Everything in one list of points, feet at y = 0. */
export async function readFigure(file, { triangles = 60000 } = {}) {
  await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }).read(file);
  const root = doc.getRoot(),
    count = (p) => p.getIndices().getCount() / 3;
  const all = () => root.listMeshes().flatMap((q) => q.listPrimitives());
  const rawMat = all()[0]?.getMaterial();
  const rawNormal = rawMat?.getNormalTexture();
  const rawMr = rawMat?.getMetallicRoughnessTexture();
  for (const q of root.listMaterials()) q.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
  await doc.transform(dequantize(), weld());
  const before = all().reduce((n, p) => n + count(p), 0);
  await doc.transform(
    simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, triangles / before), error: 0.05 }),
    prune(),
  );
  const picture = all()[0]?.getMaterial()?.getBaseColorTexture();
  if (all().length !== 1 || !picture) throw new Error(`the model must be one mesh with one colour texture, it has ${all().length} meshes`);
  const m = arrays(
    root
      .listNodes()
      .find((n) => n.getMesh())
      .getWorldMatrix(),
    all()[0],
  );
  const { width: size } = await sharp(picture.getImage()).metadata();
  const readRgb = async (tex) =>
    tex ? { size, rgb: await sharp(tex.getImage()).resize(size, size, { fit: "fill" }).removeAlpha().raw().toBuffer() } : null;
  m.pixels = await readRgb(picture);
  m.normalPixels = await readRgb(rawNormal);
  m.mrPixels = await readRgb(rawMr);
  return { m, before, after: m.idx.length / 3 };
}
function arrays(world, prim) {
  const get = (name, k) => {
    const a = prim.getAttribute(name),
      o = new Float32Array(a.getCount() * k),
      e = [];
    for (let i = 0; i < a.getCount(); i++) o.set(a.getElement(i, e), i * k);
    return o;
  };
  const pos = get("POSITION", 3),
    nor = get("NORMAL", 3),
    uv = get("TEXCOORD_0", 2),
    M = world;
  let low = Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = pos.subarray(i, i + 3);
    for (let k = 0; k < 3; k++) pos[i + k] = M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k];
    low = Math.min(low, pos[i + 1]);
  }
  for (let i = 1; i < pos.length; i += 3) pos[i] -= low;
  return link({ pos, nor, uv, idx: new Uint32Array(prim.getIndices().getArray()) });
}

export const toWebp = (rgb, size, outSize = size, quality = 88) => {
  let img = sharp(Buffer.from(rgb), { raw: { width: size, height: size, channels: 3 } });
  if (outSize !== size) img = img.resize(outSize, outSize, { fit: "fill" });
  return img.webp({ quality }).toBuffer();
};

/** Thins the skin out for the phone and keeps points where it bends: `w` = the bones' shares, of which `bends` lists the important ones. */
export function thinOut(m, w, bends, triangles) {
  const n = m.pos.length / 3,
    k = 5 + bends.length,
    more = new Float32Array(n * k);
  for (let i = 0; i < n; i++) {
    more.set(m.nor.subarray(i * 3, i * 3 + 3), i * k);
    more.set(m.uv.subarray(i * 2, i * 2 + 2), i * k + 3);
    bends.forEach((group, j) => {
      for (const b of group) more[i * k + 5 + j] += w[b][i];
    });
  }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(
    m.idx,
    m.pos,
    3,
    more,
    k,
    [0.3, 0.3, 0.3, 1.5, 1.5, ...bends.map(() => 0.8)],
    null,
    triangles * 3,
    0.05,
  );
  m.idx = idx;
}

/** Points at the same place are one point of the skin (`same`), and every point knows its neighbours. */
export function link(m) {
  const n = m.pos.length / 3,
    seen = new Map();
  m.same = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((k) => Math.round(m.pos[i * 3 + k] * 2e4)).join();
    if (!seen.has(key)) seen.set(key, i);
    m.same[i] = seen.get(key);
  }
  m.next = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < m.idx.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = m.same[m.idx[i + k]],
        b = m.same[m.idx[i + ((k + 1) % 3)]];
      if (a !== b) {
        m.next[a].add(b);
        m.next[b].add(a);
      }
    }
  return m;
}
export const at = (m, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];

/** All points that can be reached from `start` without stepping on a point where `stop` is true. */
export function reach(m, start, stop) {
  const got = new Uint8Array(m.pos.length / 3),
    todo = [m.same[start]];
  got[todo[0]] = 1;
  while (todo.length)
    for (const j of m.next[todo.pop()])
      if (!got[j] && !stop(...at(m, j))) {
        got[j] = 1;
        todo.push(j);
      }
  for (let i = 0; i < got.length; i++) got[i] = got[m.same[i]];
  return got;
}

/** Where a plane goes through the skin: `f` gives the height of a point over the plane. Pairs of points. */
export function cut(m, f) {
  const h = new Float32Array(m.pos.length / 3),
    out = [];
  for (let i = 0; i < h.length; i++) h[i] = f(...at(m, i)) || 1e-9;
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]],
      p = [];
    for (let k = 0; k < 3; k++) {
      const a = t[k],
        b = t[(k + 1) % 3];
      if (h[a] < 0 !== h[b] < 0) {
        const q = h[a] / (h[a] - h[b]),
          A = at(m, a),
          B = at(m, b);
        p.push(A.map((v, j) => v + (B[j] - v) * q));
      }
    }
    if (p.length === 2) out.push(p);
  }
  return out;
}
/** The pieces of a cut along x (or another direction), gaps under 4 mm closed: [from, to] */
export function spans(lines, along = (p) => p[0]) {
  const s = lines.map(([a, b]) => [Math.min(along(a), along(b)), Math.max(along(a), along(b))]).sort((a, b) => a[0] - b[0]),
    out = [];
  for (const [a, b] of s) {
    const last = out.at(-1);
    if (last && a - last[1] < 0.004) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Numbers on the skin run into each other like warmth: free points take the mean of their neighbours. */
export function spread(m, w, free, times) {
  const list = free.filter((i) => m.same[i] === i);
  for (let t = 0; t < times; t++)
    for (const i of list) {
      let s = 0;
      for (const j of m.next[i]) s += w[j];
      w[i] = s / m.next[i].size;
    }
  for (let i = 0; i < w.length; i++) w[i] = w[m.same[i]];
  return w;
}
export const ramp = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
