/* A generated person becomes a figure of the home: found, fitted, bound, written. One command, no hand work. */
import fs from "node:fs";
import path from "node:path";
import { buildCheck, ROOT, SRC } from "./build.mjs";
import { sortTexture } from "./figure/atlas.mjs";
import { readFigure, thinOut, toWebp } from "./figure/mesh.mjs";
import { findMarks } from "./figure/marks.mjs";
import { BENDS, fit } from "./figure/fit.mjs";
import { clothOf, findFace, makeLids, makeMask, softPoints } from "./figure/face.mjs";
import { part, writeFigure } from "./figure/write.mjs";

const KB = (f) => Math.round(fs.statSync(f).size / 1024);

export async function bind(from, to, flags = {}) {
  const kind = flags.as,
    given = flags.marks ? JSON.parse(fs.readFileSync(flags.marks, "utf8")) : {};
  if (!from || !to || !kind) return { faults: ["say which file, where to and who: bind in.glb out.glb --as shu"] };
  const { skeletonOf } = await import(await buildCheck("skeleton")),
    { dims, J, REST, bones } = skeletonOf(kind);
  const { m, before } = await readFigure(from),
    wide = Number(flags.texture ?? 1024);
  const marks = findMarks(m, dims, given),
    { w, share } = fit(m, marks, dims, { J, REST });
  const chin = dims.neck + 0.03,
    face = findFace(m, share.head, chin, given),
    cloth = clothOf(m, dims),
    found = face.eyes.length === 2,
    more = found ? { lids: makeLids(face), mask: makeMask(face, chin) } : {};
  thinOut(
    m,
    w,
    BENDS.map((g) => g.map((b) => J[b])),
    Number(flags.triangles ?? 12000),
  );
  m.image = await toWebp(sortTexture(m, wide), wide);
  const pbrWide = Math.min(512, wide);
  if (m.repackedNormal) m.normalImage = await toWebp(m.repackedNormal, wide, pbrWide, 82);
  if (m.repackedMr) m.mrImage = await toWebp(m.repackedMr, wide, pbrWide, 80);
  const isHead = (t) => t.every((v) => share.head[v]),
    top = part(m, isHead),
    body = part(m, (t) => !isHead(t));
  const round = (o) => JSON.parse(JSON.stringify(o, (_k, v) => (typeof v === "number" ? +v.toFixed(4) : v)));
  const onHead = (q) => ({ ...q, y: q.y - dims.head }),
    extras = round({
      kind,
      eyes: face.eyes.map(onHead),
      mouth: onHead(face.mouth),
      skin: face.skin,
      cloth,
      soft: found ? softPoints(m, top.from, face) : [],
    });
  const made = await writeFigure(to, { m, w, top, body, more, extras }, bones);
  console.log(
    "found:",
    JSON.stringify(
      round({
        crotch: marks.crotch,
        neck: marks.neck,
        chin: marks.chin,
        arms: marks.arms.map((a) => `${Math.round(a.lean)} degrees out`),
        eyes: face.eyes,
        mouth: face.mouth,
      }),
    ),
  );
  console.log(`${before} -> ${m.idx.length / 3} triangles (head ${made.triangles.head}), ${made.points} points, ${KB(from)} -> ${KB(to)} KB`);
  const faults = [...marks.faults, ...face.faults];
  if (flags.use && !faults.length) {
    // `home` is the figure itself, other clothes lend their body only
    const text = path.join(SRC, "models", `${kind}${flags.outfit ? `-${flags.outfit}` : ""}.glb.txt`);
    fs.writeFileSync(
      text,
      fs
        .readFileSync(to)
        .toString("base64")
        .replace(/.{120}/g, "$&\n"),
    );
    console.log(`the app uses it now: ${path.relative(ROOT, text)}`);
  }
  return { faults };
}
