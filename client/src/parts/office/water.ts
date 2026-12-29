/* 飲水機: the office water dispenser with its big bottle, hot and cold tap. */
import * as THREE from "three";
import { mat, put, cyl, sph, lathe, piece, type ColorName, type Piece } from "./lod";
import { anchor, ease, finish, mover, own, stream, tube } from "./util";
import { loft, type Ring } from "./lunch-shapes";
import { sortGlass } from "./lunch";

/** Loft whose axis is z: ring w = width, d = height, y = how far to the front, z = how far UP its centre sits. */
const face = (rings: Ring[], n: number, a = true, b = true) => { const g = loft(rings.map((r) => ({ ...r, z: -(r.z ?? 0) })), n, a, b); g.rotateX(Math.PI / 2); return g; };

export function buildWaterDispenser(): Piece {
  const root = new THREE.Group(), g = new THREE.Group(); g.position.x = -0.022; root.add(g);
  const S = (c: ColorName) => mat(c, "satin"), cream = S("cream"), dark = S("charcoal"), steel = mat("steel", "metal");
  const W = 0.41, H = 0.9, MID = 0.485, F = 0.2, nich = 0.135; // body width, height, centre height, front plane, how far the niche sits above the centre
  // body: one skin that runs round the back, over the front and up to the mouth of the niche
  const b = (inset: number, z: number): Ring => ({ w: W - inset * 2, d: H - inset * 2, r: 0.085 - inset * 0.5, y: z }), h = (grow: number, z: number): Ring => ({ w: 0.29 + grow * 2, d: 0.35 + grow * 2, r: 0.055 + grow, y: z, z: nich });
  put(g, face([b(0.045, -0.2), b(0.012, -0.188), b(0, -0.155), b(0, 0.145), b(0.006, 0.175), b(0.021, 0.193), b(0.042, F), h(0.013, F), h(0.004, F - 0.003), h(0, F - 0.01)], 5, true, false), cream, { at: [0, MID, 0] });
  put(g, face([h(0, F - 0.01), h(-0.004, F - 0.113), h(-0.02, F - 0.128)], 5, false), S("pine"), { at: [0, MID, 0] });
  put(g, loft([{ w: 0.35, d: 0.34, r: 0.06, y: 0 }, { w: 0.35, d: 0.34, r: 0.06, y: 0.05 }], 4, false, false), dark);
  // cupboard door under the niche, with a gap all round and a wooden handle
  put(g, face([{ w: 0.3, d: 0.27, r: 0.035, y: F - 0.004 }, { w: 0.3, d: 0.27, r: 0.035, y: F + 0.006 }, { w: 0.288, d: 0.258, r: 0.03, y: F + 0.011 }], 4, false), S("linen"), { at: [0, 0.255, 0] });
  put(g, tube([[0.112, 0.352, F + 0.008], [0.112, 0.348, F + 0.027], [0.112, 0.288, F + 0.027], [0.112, 0.284, F + 0.008]], 0.0075, 9, 6), S("oak"));
  // drip tray with slots
  put(g, loft([{ w: 0.235, d: 0.13, r: 0.03, y: 0.4475 }, { w: 0.25, d: 0.145, r: 0.036, y: 0.455 }, { w: 0.25, d: 0.145, r: 0.036, y: 0.4645 }, { w: 0.238, d: 0.133, r: 0.03, y: 0.467 }, { w: 0.232, d: 0.127, r: 0.028, y: 0.461 }], 3), dark, { at: [0, 0, 0.158] });
  for (let i = 0; i < 6; i++) put(g, new THREE.BoxGeometry(0.012, 0.006, 0.108), steel, { at: [-0.0925 + i * 0.037, 0.4632, 0.158], shadow: false });
  // status strip: one light for hot, one for cold
  put(g, face([{ w: 0.12, d: 0.036, r: 0.018, y: F - 0.003 }, { w: 0.12, d: 0.036, r: 0.018, y: F + 0.0035 }, { w: 0.114, d: 0.03, r: 0.015, y: F + 0.006 }], 4, false), dark, { at: [0, 0.853, 0], shadow: false });
  const lampHot = own("rose", "glow", { emissiveIntensity: 0.35 }), lampCold = own("sky", "glow", { emissiveIntensity: 0.35 });
  for (const [x, m] of [[-0.03, lampHot], [0.03, lampCold]] as const) put(g, new THREE.CircleGeometry(0.0085, 12), m, { at: [x, 0.853, F + 0.0092], shadow: false });
  // taps: steel body from the back wall, spout down, a coloured lever on top
  const TAP = 0.072, SPOUT = 0.176, lever = (x: number, c: ColorName): THREE.Group => {
    put(g, cyl(0.03, 0.034, 0.014, 12), steel, { at: [x, 0.7, F - 0.121], rot: [Math.PI / 2, 0, 0] }); put(g, cyl(0.021, 0.021, 0.1, 10, true), steel, { at: [x, 0.7, 0.13], rot: [Math.PI / 2, 0, 0] });
    put(g, lathe([[0.0125, 0.652], [0.0175, 0.655], [0.0185, 0.682], [0.0255, 0.692], [0.0245, 0.717], [0, 0.725]], 12), steel, { at: [x, 0, SPOUT] });
    const m = mover(g, `lever-${c}`, [x, 0.728, SPOUT - 0.012]);
    put(m, loft([{ w: 0.03, d: 0.03, r: 0.012, y: -0.008 }, { w: 0.054, d: 0.086, r: 0.024, y: 0.011, z: 0.022 }, { w: 0.054, d: 0.086, r: 0.024, y: 0.018, z: 0.022 }, { w: 0.044, d: 0.076, r: 0.019, y: 0.0225, z: 0.022 }], 3), S(c));
    return m;
  };
  const hot = lever(-TAP, "rose"), cold = lever(TAP, "denim");
  // cup under the cold tap; its water is a mover that is stretched upwards
  const CUP = 0.4665, tray = mover(g, "cup", [TAP, CUP, SPOUT]), cup: [number, number][] = [[0.026, 0], [0.036, 0.088], [0.0325, 0.0885], [0.0245, 0.01], [0, 0.0095]];
  put(tray, lathe(cup, 16), own("glass", "glass", { opacity: 0.5 }));
  const fill = mover(tray, "fill", [0, 0.0105, 0]), wet = own("water", "gloss", { transparent: true, opacity: 0.85, depthWrite: false });
  put(fill, lathe([[0.0238, 0], [0.0305, 0.064], [0, 0.064]], 14), wet);
  // paper cups in a tube on the right side
  const tx = W / 2 + 0.037;
  for (const y of [0.592, 0.776]) { put(g, new THREE.BoxGeometry(0.03, 0.018, 0.026), dark, { at: [W / 2 + 0.004, y, 0.02] }); put(g, lathe([[0.0365, -0.008], [0.0415, -0.008], [0.0415, 0.008], [0.0365, 0.008]], 12), dark, { at: [tx, y, 0.02] }); }
  put(g, cyl(0.005, 0.005, 0.29, 6), dark, { at: [tx - 0.0375, 0.707, 0.02] });
  put(g, lathe([[0.041, 0.842], [0.0415, 0.856], [0.031, 0.871], [0, 0.876]], 12), dark, { at: [tx, 0, 0.02] });
  const stack: [number, number][] = [[0, 0.486], [0.0215, 0.486], [0.0295, 0.553], [0.0355, 0.5555], [0.0355, 0.5615]]; for (let i = 1; i < 7; i++) stack.push([0.0275, 0.565 + (i - 1) * 0.046], [0.0295, 0.553 + i * 0.046], [0.0355, 0.5555 + i * 0.046], [0.0355, 0.5615 + i * 0.046]); stack.push([0.027, 0.845]);
  put(g, lathe(stack, 9), S("porcelain"), { at: [tx, 0, 0.02] });

  // collar and bottle: neck down, shoulders, three ribs, rounded foot at the top
  const TOP = MID + H / 2;
  put(g, lathe([[0.142, TOP - 0.004], [0.142, TOP + 0.012], [0.128, TOP + 0.026], [0.098, TOP + 0.027], [0.068, TOP + 0.012]], 20), S("pine"));
  const wall: [number, number][] = [[0.062, 0.945], [0.07, 0.976], [0.108, 0.998], [0.15, 1.025], [0.168, 1.068], [0.168, 1.13], [0.158, 1.145], [0.168, 1.16], [0.168, 1.215], [0.158, 1.23], [0.168, 1.245], [0.168, 1.334], [0.156, 1.368], [0.125, 1.383], [0.1, 1.372], [0, 1.36]];
  put(g, lathe(wall, 20), own("glass", "glass", { opacity: 0.5 }));
  const LEVEL = 1.292, inside = (y: number) => { let i = 1; while (i < wall.length - 1 && wall[i]![1] < y) i++; const [r0, y0] = wall[i - 1]!, [r1, y1] = wall[i]!; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) - 0.009; };
  const vol = [0.955, 1.025, 1.068, 1.13, 1.145, 1.16, 1.215, 1.23, 1.245, LEVEL].map((y): [number, number] => [inside(y), y]);
  put(g, lathe(vol, 18), own("water", "gloss", { transparent: true, opacity: 0.8, depthWrite: false }));
  const surf = mover(g, "surface", [0, LEVEL + 0.0005, 0]); put(surf, new THREE.CircleGeometry(vol[vol.length - 1]![0], 24), own("water", "gloss", { transparent: true, opacity: 0.9, depthWrite: false, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.12 }), { rot: [-Math.PI / 2, 0, 0], shadow: false });
  const air = own("porcelain", "gloss", { transparent: true, opacity: 0.68, depthWrite: false }), bubbles = [0.024, 0.016, 0.03, 0.013, 0.02, 0.017].map((r, i) => { const m = mover(g, `bubble-${i}`, [0, 1, 0]); put(m, sph(r, 8, 5), air, { shadow: false }); return m; });
  finish(root); sortGlass(root);
  root.traverse((o) => { if (o instanceof THREE.Mesh && o.material === air) o.renderOrder = 2; });
  const jet = stream(g, TAP, 0.654, CUP + 0.012, SPOUT, 0.0095, "water", 0.9);

  let last = 0, level = 0, phase = 0, flow = 0;
  return piece("water-dispenser", root, { label: "飲水機", footprint: [0.48, 0.46], height: 1.39, anchors: [anchor("use", "stand", [0.05, 0, 0.55], Math.PI, [0, 0.85])] },
    (k, t) => {
      const dt = THREE.MathUtils.clamp(t - last, 0, 0.1); last = t;
      const e = ease(k);
      // the cup fills in about five seconds, then the lever comes up again; switched off, the cup is empty for the next one
      level = k > 0.4 ? Math.min(1, level + dt * 0.21 * e) : level * Math.max(0, 1 - dt * 5) * (k < 0.02 ? 0 : 1);
      const want = k > 0.05 && level < 1 ? Math.min(1, k * 1.4) : 0; flow = k < 0.02 ? 0 : flow + (want - flow) * Math.min(1, dt * 9); phase += dt * (0.12 + 0.3 * flow);
      cold.rotation.x = -0.26 + 0.42 * flow; hot.rotation.x = -0.26;
      jet.update(flow, t); if (flow > 0.03) { const y = CUP + 0.012 + 0.064 * level, s = (0.654 - y) / (0.654 - CUP - 0.012); jet.group.scale.set(0.6 + 0.4 * flow, s, 0.6 + 0.4 * flow); }
      fill.visible = level > 0.01; fill.scale.set(0.95 + 0.05 * level, Math.max(0.02, level), 0.95 + 0.05 * level); fill.rotation.z = Math.sin(t * 9) * 0.02 * flow;
      surf.rotation.set(Math.sin(t * 5) * 0.03 * flow, 0, Math.cos(t * 4.3) * 0.03 * flow);
      bubbles.forEach((m, i) => { const u = (phase * (0.8 + (i % 3) * 0.17) + i * 0.171) % 1, up = u * u * 0.35 + u * 0.65; const a = i * 2.4 + Math.sin(t * 2 + i) * 0.25, r = 0.02 + 0.075 * Math.min(1, u * 3) * (0.55 + (i % 2) * 0.45); m.visible = flow > 0.06; m.position.set(Math.cos(a) * r, 1.0 + up * (LEVEL - 1.012), Math.sin(a) * r); const s = flow * Math.min(1, u * 6) * (u > 0.94 ? (1 - u) / 0.06 : 1) * (0.7 + 0.5 * u); m.scale.set(s * (1 + 0.1 * Math.sin(t * 11 + i)), s, s); });
      lampCold.emissiveIntensity = 0.35 + 1.1 * flow; lampHot.emissiveIntensity = 0.35;
    });
}
