/* Writes the bound figure as a GLB: `body` on the bones, `head`, `lids` and `mask` hanging on the head bone. Any viewer can open it. */
import fs from "node:fs";
import { Document, NodeIO, VertexLayout } from "@gltf-transform/core";
import { KHRMeshQuantization, EXTTextureWebP } from "@gltf-transform/extensions";

const SCALE = 2; // whole numbers of 16 bit reach from -2 to 2 metres

/** the triangles of one part with only the points they use */
export function part(m, use) {
  const map = new Map(),
    idx = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    if (use(t))
      for (const v of t) {
        if (!map.has(v)) map.set(v, map.size);
        idx.push(map.get(v));
      }
  }
  return { idx: Uint16Array.from(idx), from: [...map.keys()] };
}

export async function writeFigure(file, { m, w, top, body, more, extras }, bones) {
  const doc = new Document(),
    buffer = doc.createBuffer(),
    scene = doc.createScene("figure");
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const skin = doc.createTexture("skin").setImage(m.image).setMimeType("image/webp");
  const cloth = doc.createMaterial("figure").setBaseColorTexture(skin).setRoughnessFactor(0.8).setMetallicFactor(0);
  if (m.normalImage) {
    cloth.setNormalTexture(doc.createTexture("normal").setImage(m.normalImage).setMimeType("image/webp"));
  }
  if (m.mrImage) {
    cloth
      .setMetallicRoughnessTexture(doc.createTexture("mr").setImage(m.mrImage).setMimeType("image/webp"))
      .setRoughnessFactor(1)
      .setMetallicFactor(1);
  }
  const acc = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const nodes = bones.map((b) => doc.createNode(b.name).setTranslation(b.at).setRotation(b.turn));
  bones.forEach((b, i) => (b.parent < 0 ? scene.addChild(nodes[i]) : nodes[b.parent].addChild(nodes[i])));
  const headBone = bones.findIndex((b) => b.name === "head"),
    at = bones[headBone].world;

  const shape = (p, move, src = m) => {
    const pos = new Int16Array(p.from.length * 3),
      nor = new Int8Array(p.from.length * 3);
    p.from.forEach((v, i) => {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = Math.round(((src.pos[v * 3 + k] - move[k]) / SCALE) * 32767);
        nor[i * 3 + k] = Math.round(src.nor[v * 3 + k] * 127);
      }
    });
    return doc
      .createPrimitive()
      .setIndices(acc("SCALAR", p.idx))
      .setAttribute("POSITION", acc("VEC3", pos, true))
      .setAttribute("NORMAL", acc("VEC3", nor, true))
      .setMaterial(cloth);
  };
  const uvOf = (p) => {
    const uv = new Uint16Array(p.from.length * 2);
    p.from.forEach((v, i) => {
      for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(Math.min(1, Math.max(0, m.uv[v * 2 + k])) * 65535);
    });
    return acc("VEC2", uv, true);
  };

  const joints = new Uint8Array(body.from.length * 4),
    weights = new Uint8Array(body.from.length * 4);
  body.from.forEach((v, i) => {
    const best = w
        .map((one, j) => [j, one[v]])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      sum = best.reduce((s, q) => s + q[1], 0) || 1;
    let left = 255;
    for (let k = 3; k >= 0; k--) {
      const q = k ? Math.round((best[k][1] / sum) * 255) : left;
      joints[i * 4 + k] = q ? best[k][0] : 0;
      weights[i * 4 + k] = q;
      left -= q;
    }
  });
  const inverse = new Float32Array(bones.flatMap((b) => b.inverse.map((v, k) => (k < 12 ? v * SCALE : v))));
  const rig = doc.createSkin("bones").setInverseBindMatrices(acc("MAT4", inverse));
  nodes.forEach((n) => rig.addJoint(n));
  const mesh = (name, prim) => doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
  scene.addChild(
    mesh(
      "body",
      shape(body, [0, 0, 0])
        .setAttribute("TEXCOORD_0", uvOf(body))
        .setAttribute("JOINTS_0", acc("VEC4", joints))
        .setAttribute("WEIGHTS_0", acc("VEC4", weights, true)),
    ).setSkin(rig),
  );
  nodes[headBone].addChild(mesh("head", shape(top, at).setAttribute("TEXCOORD_0", uvOf(top))).setScale([SCALE, SCALE, SCALE]));
  for (const [name, one] of Object.entries(more)) {
    const all = { idx: one.idx, from: [...Array(one.pos.length / 3).keys()] },
      prim = shape(all, at, one).setMaterial(doc.createMaterial(name).setRoughnessFactor(0.6).setMetallicFactor(0));
    if (one.col)
      prim.setAttribute(
        "COLOR_0",
        acc(
          "VEC3",
          Uint8Array.from(one.col, (v) => Math.round(v * 255)),
          true,
        ),
      );
    nodes[headBone].addChild(mesh(name, prim).setScale([SCALE, SCALE, SCALE]));
  }
  doc.getRoot().setExtras({ ...extras, scale: SCALE });
  const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTTextureWebP]).setVertexLayout(VertexLayout.SEPARATE);
  fs.writeFileSync(file, await io.writeBinary(doc));
  return { triangles: { body: body.idx.length / 3, head: top.idx.length / 3 }, points: body.from.length + top.from.length };
}
