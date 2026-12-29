/* Electric gooseneck kettle on its base, for the pantry counter. Label: 茶水間燒水壺. */
import * as THREE from "three";
import { mat, put, cyl, sph, lathe, torus, piece, type ColorName, type Piece } from "./lod";
import { anchor, css, ease, finish, mover, own, pad, tube, upright } from "./util";
import { vapor } from "./vapor";

type P3 = [number, number, number];
const clamp = THREE.MathUtils.clamp;
/** Tube whose radius changes along its way: radius(u), u 0..1. */
function taper(pts: P3[], radius: (u: number) => number, seg = 18, rs = 10): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), g = new THREE.TubeGeometry(c, seg, 1, rs, false), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, o); const r = radius(i / seg); for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; v.fromBufferAttribute(p, k).sub(o).multiplyScalar(r).add(o); p.setXYZ(k, v.x, v.y, v.z); } }
  return g;
}

export function buildKettle(color: ColorName = "denim"): Piece {
  const g = new THREE.Group(), all = new THREE.Group(); all.rotation.y = -0.32; g.add(all);
  const body = mat(color, "satin"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal"), wood = mat("honey", "satin"), cream = mat("cream", "satin");
  const lampMat = own("charcoal", "satin", { emissive: new THREE.Color(css("terracotta")), emissiveIntensity: 0 });

  /* base plate with a small tongue for the switch; a ring of light runs around it */
  put(all, lathe([[0.138, 0], [0.143, 0.006], [0.14, 0.021], [0.131, 0.027], [0, 0.027]], 28), dark);
  put(all, pad(0.092, 0.1, 0.021, 0.03, 0.007, { n: 4, edgeSeg: 2 }), dark, { at: [0, 0.0106, 0.14] });
  put(all, lathe([[0.1235, 0.0265], [0.1275, 0.03], [0.1235, 0.0345]], 28), lampMat, { shadow: false });
  const lever = mover(all, "switch", [-0.012, 0.022, 0.166]); put(lever, pad(0.036, 0.034, 0.012, 0.01, 0.005, { n: 3, edgeSeg: 2 }), cream, { at: [0, 0.003, 0], shadow: false });
  put(all, sph(0.0075, 8, 5), lampMat, { at: [0.024, 0.02, 0.166], shadow: false });

  /* the pot: a soft bell with a slim neck */
  const pot = mover(all, "pot", [0, 0.034, 0]), R: [number, number][] = [[0.112, 0], [0.122, 0.003], [0.131, 0.016], [0.134, 0.036], [0.131, 0.062], [0.122, 0.092], [0.108, 0.122], [0.094, 0.15], [0.084, 0.174], [0.08, 0.194]];
  put(pot, lathe(R, 28), body);
  put(pot, lathe([[0.0795, 0.192], [0.0845, 0.195], [0.0845, 0.201], [0.078, 0.204]], 26), steel);
  // gooseneck: a wide root low on the belly, a slim neck, a lip that points away
  const neck: P3[] = [[0.108, 0.055, 0], [0.152, 0.052, 0], [0.184, 0.075, 0], [0.19, 0.118, 0], [0.194, 0.16, 0], [0.218, 0.19, 0], [0.25, 0.194, 0]];
  put(pot, taper(neck, (u) => 0.0125 + 0.0175 * Math.pow(1 - u, 2.4) + 0.002 * Math.max(0, (u - 0.93) / 0.07), 16, 8), body);
  put(pot, cyl(0.0125, 0.0125, 0.002, 12), dark, { at: [0.2486, 0.194, 0], rot: [0, 0, Math.PI / 2], shadow: false }); put(pot, torus(0.0142, 0.0026, 5, 14), body, { at: [0.2492, 0.194, 0], rot: [0, Math.PI / 2, 0], shadow: false });
  // handle: a steel loop with a thick wooden grip
  put(pot, tube([[-0.078, 0.172, 0], [-0.118, 0.19, 0], [-0.165, 0.186, 0], [-0.191, 0.15, 0], [-0.19, 0.105, 0], [-0.168, 0.066, 0], [-0.126, 0.05, 0]], 0.0088, 16, 6), steel);
  put(pot, taper([[-0.146, 0.1925, 0], [-0.172, 0.18, 0], [-0.19, 0.15, 0], [-0.1905, 0.115, 0], [-0.18, 0.083, 0]], (u) => 0.0125 + 0.0065 * Math.pow(Math.sin(Math.PI * clamp(u, 0.02, 0.98)), 0.55), 10, 8), wood);
  for (const [x, y] of [[-0.146, 0.1925], [-0.18, 0.083]] as const) put(pot, sph(0.0128, 9, 6), wood, { at: [x, y, 0] });
  // water window, set into the belly
  const win = new THREE.Group(); win.position.set(0, 0.092, 0.1195); win.rotation.x = -0.4; pot.add(win);
  put(win, upright(pad(0.05, 0.108, 0.014, 0.025, 0.004, { n: 4, edgeSeg: 2 })), steel, { at: [0, 0, 0] });
  put(win, upright(pad(0.034, 0.092, 0.004, 0.017, 0.001, { n: 4, edgeSeg: 1 })), mat("ink", "gloss"), { at: [0, 0, 0.0065], shadow: false });
  const fill = new THREE.Shape(), fr = 0.0145; fill.moveTo(-fr, 0.016); fill.lineTo(-fr, -0.0285); fill.absarc(0, -0.0285, fr, Math.PI, Math.PI * 2, false); fill.lineTo(fr, 0.016);
  put(win, new THREE.ShapeGeometry(fill, 8), mat("water", "gloss"), { at: [0, 0, 0.0092], shadow: false });
  for (let i = 0; i < 3; i++) put(win, new THREE.BoxGeometry(0.009, 0.0025, 0.0016), cream, { at: [0.0105, -0.016 + i * 0.024, 0.0104], shadow: false });
  const bubbles = [0, 1, 2].map((i) => { const b = mover(win, `bubble${i}`, [0, 0, 0.0105]); put(b, sph(0.0044 - i * 0.0006, 6, 4), mat("porcelain", "gloss"), { shadow: false }); return b; });
  // lid
  const lid = mover(pot, "lid", [0, 0.204, 0]);
  put(lid, lathe([[0.0755, -0.001], [0.0755, 0.006], [0.066, 0.016], [0.04, 0.024], [0, 0.027]], 28), body);
  put(lid, lathe([[0.017, 0.024], [0.0095, 0.029], [0.0095, 0.036]], 12), steel); put(lid, lathe([[0.009, 0.034], [0.019, 0.04], [0.0225, 0.051], [0.0185, 0.062], [0.008, 0.0675], [0, 0.068]], 14), wood);

  finish(g);
  const jet = vapor(pot, [0.262, 0.2, 0], 5, 0.038, 0.34, 0.07), leak = vapor(pot, [-0.02, 0.23, 0.05], 2, 0.028, 0.2, -0.04);

  let run = false, time = 0, lastT = 0, puffs = 0, down = 0, glow = 0;
  const out = piece("kettle", g, { label: "茶水間燒水壺", footprint: [0.5, 0.4], height: 0.31, mount: "surface", anchors: [anchor("use", "stand", [0, -0.78, 0.62], Math.PI, [0, 0.95])] }, (k, t) => {
    const dt = clamp(t - lastT, 0, 0.1), near = (a: number, b: number, s: number) => a + (b - a) * Math.min(1, dt * s); lastT = t;
    if (k > 0.5 && !run) { run = true; time = 0; g.userData.state = "boiling"; }
    if (k < 0.5 && run) { run = false; if (g.userData.state === "boiling") g.userData.state = "idle"; }
    if (run && g.userData.state === "boiling") { time += dt; if (time >= 6) g.userData.state = "boiled"; }
    const boiling = g.userData.state === "boiling", heat = boiling ? ease(clamp((time - 0.8) / 4, 0, 1)) : 0;
    glow = near(glow, boiling ? 1 : 0, 7); down = near(down, boiling ? 1 : 0, 16); lampMat.emissiveIntensity = glow * (1.5 + Math.sin(t * 5) * 0.2);
    lever.rotation.x = -0.3 + down * 0.6;
    pot.position.x = Math.sin(t * 42) * 0.0017 * heat; pot.rotation.z = Math.sin(t * 37) * 0.005 * heat;
    lid.position.y = 0.204 + Math.max(0, Math.sin(t * 29)) * 0.0055 * heat; lid.rotation.z = Math.sin(t * 23) * 0.028 * heat; lid.rotation.x = Math.sin(t * 19) * 0.018 * heat;
    bubbles.forEach((b, i) => { const u = (t * (0.75 + i * 0.17) + i * 0.37) % 1; b.visible = heat > 0.08; b.position.set(Math.sin(i * 2.4 + t * 3) * 0.007, -0.036 + u * 0.047, 0.0105); });
    puffs = near(puffs, heat, boiling ? 3 : 0.8); jet.update(puffs, t); leak.update(clamp(puffs * 1.4 - 0.4, 0, 1) * 0.8, t + 3);
  });
  g.userData.state = "idle"; out.userData.animate!(0, 0); return out;
}
