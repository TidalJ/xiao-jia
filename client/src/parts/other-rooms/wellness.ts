/* Wellness things.
   buildFootBasin    泡腳盆. Stands in front of a sofa seat, one for each person. animate(k, t): k = steam 0..1, t = seconds
                     (herbs bob, puffs in "mv-steam" rise, swell and fade; hidden at k = 0)
   buildCuppingTray  拔罐. Surface piece, origin at the bottom of the tray. animate(k): the little burner's flame (k = 0 off).
                     Its anchor gives x and z only: the feet belong on the floor below, so subtract the nightstand's height
   buildCup          one glass cup, rim down at y = 0, radius 0.075, for a character's back */
import * as THREE from "three";
import { C, cyl, lathe, mat, mergeStatic, piece, put, rbox, torus, type Piece } from "../shared/kit";
import { clamp01, rrect, slab, smooth, sweep, warp, atRest } from "./soft";

const HALF = Math.PI / 2, TAU = Math.PI * 2;

/* ---------------------------------------------------------------- basin */
/** Outline of the tub at height y: half width a, half depth b (outside of the staves). */
const TUB = { h: 0.265, wall: 0.026, staves: 22 };
const tubA = (y: number) => 0.262 + 0.044 * Math.pow(y / TUB.h, 0.8), tubB = (y: number) => tubA(y) - 0.088;
/** Angles that cut an ellipse into n pieces of equal length, starting at +X. */
function evenAngles(a: number, b: number, n: number) {
  const N = 1440, len = [0]; let px = a, pz = 0;
  for (let i = 1; i <= N; i++) { const q = (i / N) * TAU, x = Math.cos(q) * a, z = Math.sin(q) * b; len.push(len[i - 1]! + Math.hypot(x - px, z - pz)); px = x; pz = z; }
  const out: number[] = []; let j = 0;
  for (let k = 0; k < n; k++) { const want = (k / n) * len[N]!; while (len[j + 1]! < want) j++; out.push(((j + (want - len[j]!) / (len[j + 1]! - len[j]!)) / N) * TAU); }
  return out;
}
/** Point on the tub wall: angle q, height y, distance `out` from the outer surface along its normal. */
const wall = (q: number, y: number, out: number): [number, number, number] => {
  const a = tubA(y), b = tubB(y), nx = Math.cos(q) / a, nz = Math.sin(q) / b, l = Math.hypot(nx, nz);
  return [Math.cos(q) * a + (nx / l) * out, y, Math.sin(q) * b + (nz / l) * out];
};
/** Closed band around the tub: `rows` = [height, out] from the outside bottom over the top to the inside; `shape` moves single columns. */
function around(angles: number[], rows: [number, number][], shape: (col: number, y: number, out: number) => [number, number] = (_c, y, o) => [y, o], deg = 38) {
  const n = angles.length, pos: number[] = [], idx: number[] = [];
  for (const [y, o] of rows) angles.forEach((q, c) => { const [yy, oo] = shape(c, y, o); pos.push(...wall(q, yy, oo)); });
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < n; c++) { const a = r * n + c, b = r * n + ((c + 1) % n), d = a + n, e = b + n; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(n * rows.length * 2).fill(0), 2)); g.setIndex(idx);
  return smooth(g, deg);
}
/** Little leaf or petal lying on the water, edges curling up. */
function floatie(len: number, w: number, curl: number, blunt: number) {
  const s = new THREE.Shape(); s.moveTo(-len / 2, 0);
  s.bezierCurveTo(-len * 0.3, -w * 0.62, len * 0.2, -w * 0.62, len / 2, -w * blunt); if (blunt) s.quadraticCurveTo(len * 0.44, 0, len / 2, w * blunt);
  s.bezierCurveTo(len * 0.2, w * 0.62, -len * 0.3, w * 0.62, -len / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false, curveSegments: 4 }).rotateX(-HALF);
  return warp(g, (v) => { v.y += curl * ((v.z / w) ** 2 * 2.4 + (v.x / len) ** 2 * 0.8); });
}

export function buildFootBasin(): Piece {
  const g = new THREE.Group(), wood = mat("oak", "satin"), brass = mat("brass", "metal"), H = TUB.h, W = TUB.wall;
  // staves: four columns each, the first sits in the groove between two boards
  const n = TUB.staves, per = 4, cuts = evenAngles(tubA(0.15), tubB(0.15), n);
  const angles = cuts.flatMap((a, i) => { const b = cuts[i + 1] ?? TAU; return [0, 0.1, 0.5, 0.9].map((f) => a + (b - a) * f); });
  const rows: [number, number][] = [[0.0, -0.006], [0.006, 0], [H - 0.011, 0], [H - 0.002, -0.005], [H, -0.012], [H - 0.002, -W + 0.004], [H - 0.012, -W], [0.16, -W]];
  const under = (c: number) => Math.abs(Math.sin(angles[c]!)) * tubB(0.15) < 0.046; // hidden behind a handle board
  put(g, around(angles, rows, (c, y, o) => (under(c) ? [Math.min(y, H - 0.01), Math.min(o, -0.012)] : c % per ? [y, o] : [y > H - 0.02 ? y - 0.006 : y, o > -W / 2 ? o - 0.0065 : o + 0.004])), wood);
  put(g, new THREE.CircleGeometry(1, 28), wood, { at: [0, 0.003, 0], rot: [HALF, 0, 0], scale: [tubA(0) - 0.014, tubB(0) - 0.014, 1], shadow: false });
  // two raised staves with a hand hole
  const slope = Math.atan(0.044 / H), hs = rrect(0.104, 0.36, [0.048, 0.048, 0.01, 0.01]);
  hs.holes.push(rrect(0.056, 0.026, 0.013).getPoints(2).reduce((p, v, i) => { if (i) p.lineTo(v.x, v.y + 0.125); else p.moveTo(v.x, v.y + 0.125); return p; }, new THREE.Path()));
  const grip = slab(hs, W + 0.01, 0.008, 3, 1);
  for (const s of [-1, 1]) { const o = new THREE.Group(); o.position.set(s * (tubA(0.18) - 0.0025 - (W + 0.01) / 2), 0.182, 0); o.rotation.set(0, s * HALF, 0); g.add(o); put(o, grip, wood, { rot: [slope, 0, 0] }); }
  // two brass hoops
  const loop = evenAngles(tubA(0.15), tubB(0.15), 46);
  const hoop = (y: number, h: number) => around(loop, [[y, -0.004], [y + 0.0025, 0.0105], [y + h - 0.0025, 0.0105], [y + h, -0.004]], undefined, 50);
  put(g, hoop(0.045, 0.026), brass); put(g, hoop(0.186, 0.026), brass);
  // warm water
  const wy = 0.205, wa = tubA(wy) - W + 0.004, wb = tubB(wy) - W + 0.004;
  put(g, new THREE.CircleGeometry(1, 40), mat("water", "gloss"), { at: [0, wy, 0], rot: [-HALF, 0, 0], scale: [wa, wb, 1], shadow: false });

  // herbs, kept near the rim so that the feet have the middle
  const leaf = floatie(0.084, 0.04, 0.006, 0), petal = floatie(0.042, 0.038, 0.007, 0.26), slice = cyl(0.026, 0.024, 0.008, 11), core = torus(0.016, 0.0028, 3, 11);
  const green = mat("leaf", "satin"), pink = mat("rose", "satin"), rafts: THREE.Group[] = [];
  type Bit = ["leaf" | "petal" | "ginger", number, number, number];
  ([[["leaf", -0.2, 0.052, 0.45], ["leaf", -0.226, -0.04, 1.35], ["ginger", -0.148, 0.09, 0], ["petal", -0.208, 0.006, 1.2], ["petal", -0.098, 0.125, 2.5], ["petal", 0.04, 0.102, 0.3], ["petal", 0.17, -0.098, 3.4]],
    [["leaf", 0.192, 0.068, -0.55], ["leaf", 0.012, 0.15, 0.05], ["ginger", 0.144, 0.108, 1], ["ginger", 0.226, -0.022, 2], ["petal", 0.232, 0.03, 0.9], ["petal", 0.1, 0.143, 2.2], ["petal", -0.02, -0.15, 1.8]]] as Bit[][]).forEach((bits, i) => {
    const raft = new THREE.Group(); raft.name = `mv-herbs-${i}`; g.add(raft); rafts.push(raft);
    for (const [kind, x, z, r] of bits) {
      put(raft, kind === "leaf" ? leaf : kind === "petal" ? petal : slice, kind === "leaf" ? green : kind === "petal" ? pink : wood, { at: [x, wy + (kind === "ginger" ? 0.003 : 0.001), z], rot: [0, r, 0] });
      if (kind === "ginger") put(raft, core, wood, { at: [x, wy + 0.007, z], rot: [HALF, 0, 0], shadow: false });
    }
    mergeStatic(raft);
  });

  const steam = makeSteam(5, wy + 0.03, wa * 0.72, wb * 0.72); g.add(steam.group);
  mergeStatic(g);
  return atRest(piece("footBasin", g, {
    label: "泡腳盆", footprint: [0.66, 0.46], height: 0.36,
    anchors: [{ name: "soak", at: [0, 0.4, -0.42], facing: 0, pose: "sit", approach: [0.68, -0.05] }],
  }, (k, t) => {
    rafts.forEach((o, i) => { o.position.set(Math.sin(t * 0.5 + i * 2) * 0.004, Math.sin(t * 1.3 + i * 2.2) * 0.0015, Math.cos(t * 0.37 + i) * 0.004); o.rotation.y = Math.sin(t * 0.3 + i * 1.6) * 0.03; });
    steam.update(k, t);
  }));
}

/** Soft steam: puffs of three overlapping discs that are clear at the edge, always turned to the camera.
    One mesh and one material for all puffs; positions and fading are written into its vertices. */
function makeSteam(count: number, y0: number, sx: number, sz: number) {
  const SEG = 8, RINGS = [0, 0.38, 0.72, 1], FADE = [1, 0.72, 0.24, 0], LOBES = [[0, 0, 1], [-0.62, -0.2, 0.72], [0.55, -0.34, 0.66]] as const;
  // where they leave the water: the sides and the front, clear of shins and knees
  const SOURCES = [[-0.8, 0.35], [0.55, 0.8], [0.95, -0.1], [-0.35, 0.95], [0.1, 1]] as const;
  const perDisc = 1 + SEG * 3, total = count * LOBES.length * perDisc, pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 4).fill(1), idx: number[] = [];
  for (let d = 0; d < count * LOBES.length; d++) {
    const o = d * perDisc, at = (r: number, i: number) => o + 1 + (r - 1) * SEG + (i % SEG);
    for (let i = 0; i < SEG; i++) { idx.push(o, at(1, i), at(1, i + 1)); for (let r = 1; r < 3; r++) idx.push(at(r, i), at(r + 1, i), at(r, i + 1), at(r, i + 1), at(r + 1, i), at(r + 1, i + 1)); }
  }
  for (let i = 0; i < total; i++) nor[i * 3 + 1] = 1; // lit like the top of a cloud
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y0 + 0.3, 0), 0.6); geo.boundingBox = new THREE.Box3(new THREE.Vector3(-sx, y0, -sz), new THREE.Vector3(sx, y0 + 0.6, sz));
  const m = new THREE.MeshStandardMaterial({ color: C.porcelain, emissive: C.porcelain, emissiveIntensity: 0.35, roughness: 1, transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, name: "steam" });
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 3; mesh.castShadow = mesh.receiveShadow = false;
  const right = new THREE.Vector3(0.88, 0, -0.48), up = new THREE.Vector3(-0.25, 0.86, -0.45), q = new THREE.Quaternion(), w = new THREE.Quaternion();
  mesh.onBeforeRender = (_r, _s, cam) => { q.copy(cam.getWorldQuaternion(q)).premultiply(mesh.getWorldQuaternion(w).invert()); right.set(1, 0, 0).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q); };
  const group = new THREE.Group(); group.name = "mv-steam"; group.visible = false; group.add(mesh);
  const update = (k: number, t: number) => {
    const on = clamp01(k); group.visible = on > 0.01; if (!group.visible) return;
    let v = 0;
    for (let p = 0; p < count; p++) {
      const life = (t * 0.19 + p / count) % 1, fade = on * 0.78 * Math.min(1, life / 0.2) * Math.pow(1 - life, 0.9);
      const size = (0.055 + 0.1 * Math.pow(life, 0.75)) * (0.75 + 0.25 * on), drift = Math.sin(t * 0.7 + p * 1.9) * 0.035 * life;
      const [px, pz] = SOURCES[p % SOURCES.length]!, cx = px * sx * (1 - 0.25 * life) + drift, cz = pz * sz + 0.03 * life, cy = y0 + life * 0.48;
      for (let l = 0; l < LOBES.length; l++) {
        const [lx, ly, ls] = LOBES[l]!, sp = t * 0.35 * (p % 2 ? 1 : -1) + p, ox = (lx * Math.cos(sp) - ly * Math.sin(sp)) * size, oy = (lx * Math.sin(sp) + ly * Math.cos(sp)) * size;
        for (let i = 0; i < perDisc; i++) {
          const r = i ? Math.floor((i - 1) / SEG) + 1 : 0, g = ((i - 1) % SEG) / SEG * TAU, R = RINGS[r]! * size * ls * (1 + 0.1 * Math.sin(g * 3 + p + l * 2)), X = ox + (i ? Math.cos(g) * R : 0), Y = oy + (i ? Math.sin(g) * R : 0);
          pos[v * 3] = cx + right.x * X + up.x * Y; pos[v * 3 + 1] = cy + right.y * X + up.y * Y; pos[v * 3 + 2] = cz + right.z * X + up.z * Y; col[v * 4 + 3] = fade * FADE[r]!; v++;
        }
      }
    }
    geo.attributes.position!.needsUpdate = true; geo.attributes.color!.needsUpdate = true;
  };
  return { group, update };
}

/* -------------------------------------------------------------- cupping */
/** Glass cup, rim down at y = 0: clear dome, thicker rim, a knob and one curved glint. */
function cup(r: number, seg = 16): THREE.Group {
  const g = new THREE.Group(), s = r / 0.075, clear = mat("glass", "glass"), solid = mat("glass", "gloss");
  put(g, lathe([[0.0705, 0.006], [0.074, 0.032], [0.072, 0.058], [0.062, 0.083], [0.042, 0.102], [0, 0.111]], seg), clear, { scale: s, shadow: false });
  put(g, torus(0.0705, 0.0046, 5, seg), solid, { at: [0, 0.0046 * s, 0], rot: [HALF, 0, 0], scale: s });
  put(g, lathe([[0.012, 0.106], [0.009, 0.113], [0.0165, 0.121], [0.018, 0.128], [0.0125, 0.136], [0, 0.1385]], 10), solid, { scale: s });
  const glint = [[0.0745, 0.03], [0.0735, 0.052], [0.066, 0.076], [0.054, 0.094]].map(([q, y], i) => { const a = -0.5 + i * 0.04; return new THREE.Vector3(Math.sin(a) * q!, y!, Math.cos(a) * q!); });
  put(g, sweep([[0.004, 0], [0, 0.0012], [-0.004, 0], [0, -0.0012]], new THREE.CatmullRomCurve3(glint).getPoints(6), (u) => Math.max(0.15, Math.sin(Math.PI * u)), new THREE.Vector3(-0.48, 0, 0.88)), solid, { scale: s, shadow: false });
  return g;
}
export function buildCup(): Piece {
  const g = cup(0.075, 24);
  mergeStatic(g);
  return piece("cup", g, { footprint: [0, 0], height: 0.14, mount: "surface", anchors: [] });
}

export function buildCuppingTray(): Piece {
  const g = new THREE.Group(), lacquer = mat("terracotta", "gloss"), brass = mat("brass", "metal"), linen = mat("cream", "fabric");
  const w = 0.42, d = 0.32, h = 0.036;
  // lacquered tray: a base plate and a raised lip with a soft edge
  put(g, slab(rrect(w - 0.02, d - 0.02, 0.05), 0.014, 0.004, 3, 1), lacquer, { at: [0, 0.007, 0], rot: [-HALF, 0, 0] });
  const lip = rrect(w, d, 0.06); lip.holes.push(rrect(w - 0.028, d - 0.028, 0.047) as THREE.Path);
  put(g, slab(lip, h, 0.007, 3, 2), lacquer, { at: [0, h / 2 + 0.002, 0], rot: [-HALF, 0, 0] });
  // folded cloth on the left, four cups two by two
  ([[0, 0.011, 0], [0.002, 0.0225, 0.02], [-0.001, 0.034, -0.015]] as const).forEach(([x, y, r]) => put(g, rbox(0.106 - y * 0.12, 0.0118, 0.228 - y * 0.15, 0.0056, 1), linen, { at: [-0.134 + x, 0.0145 + y - 0.005, 0], rot: [0, r, 0] }));
  for (const [x, z, r] of [[-0.02, -0.066, 0.054], [0.092, -0.056, 0.047], [-0.018, 0.064, 0.05], [0.094, 0.062, 0.054]] as const) { const c = cup(r); c.position.set(x, 0.0145, z); g.add(c); }
  // spirit burner
  const b = new THREE.Group(); b.position.set(0.166, 0.014, -0.003); g.add(b);
  put(b, lathe([[0, 0], [0.019, 0], [0.026, 0.014], [0.022, 0.027], [0.0105, 0.034], [0.0105, 0.041], [0.0145, 0.044], [0, 0.046]], 12), brass);
  const flame = new THREE.Group(); flame.name = "mv-flame"; flame.position.copy(b.position).add(new THREE.Vector3(0, 0.045, 0)); flame.visible = false; g.add(flame);
  put(flame, lathe([[0, 0], [0.0075, 0.007], [0.0085, 0.014], [0.0045, 0.028], [0, 0.04]], 10), mat("apricot", "glow"), { shadow: false });
  mergeStatic(flame); mergeStatic(g);
  return atRest(piece("cuppingTray", g, {
    label: "拔罐", footprint: [w, d], height: 0.12, mount: "surface",
    anchors: [{ name: "use", at: [0, 0, 0.55], facing: Math.PI, pose: "stand", approach: [0, 0.62] }],
  }, (k, t) => { flame.visible = k > 0.02; const f = k * (1 + Math.sin(t * 11) * 0.09 + Math.sin(t * 17) * 0.06); flame.scale.set(0.8 + 0.2 * k, Math.max(0.01, f), 0.8 + 0.2 * k); }));
}
