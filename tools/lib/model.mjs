/* Makes a generated model small enough for a phone and says what is wrong with it. The original file is not changed. */
import fs from "node:fs";
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const triangles = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  .reduce((n, p) => n + (p.getIndices() ?? p.getAttribute("POSITION")).getCount() / 3, 0);

export async function makeSmall(from, to, flags = {}) {
  if (!from || !to) return { faults: ["say which file and where to: model in.glb out.glb"] };
  const want = Number(flags.triangles ?? 20000), size = Number(flags.texture ?? 1024), faults = [];
  const err = Number(flags.error ?? 0.008);
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  const doc = await io.read(from), root = doc.getRoot(), before = triangles(doc);
  if (!root.listTextures().length) faults.push("no colours in it: export with textures");
  const { min, max } = getBounds(root.getDefaultScene() ?? root.listScenes()[0]);
  const [w, h, d] = max.map((v, i) => v - min[i]);
  await doc.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, want / before), error: err, lockBorder: true }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size], quality: 90 }),
    dedup(),
    prune(),
    meshopt({ encoder: MeshoptEncoder }),
  );
  await io.write(to, doc);
  const after = triangles(doc), kb = (f) => Math.round(fs.statSync(f).size / 1024);
  if (after > want * 1.1) faults.push(`still ${Math.round(after)} triangles, wanted ${want}`);
  console.log(`${Math.round(before)} -> ${Math.round(after)} triangles, ${kb(from)} -> ${kb(to)} KB, width ${w.toFixed(2)} height ${h.toFixed(2)} depth ${d.toFixed(2)}`);
  return { faults };
}
