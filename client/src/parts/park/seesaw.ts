/* The seesaw: one long paddle-shaped board on a turned axle. The board is open where the riders' legs hang,
   so nobody's feet go through wood, and the low side's shoes just reach the lawn. Rubber bellows on cream feet catch the ends. */
import * as THREE from "three";
import { put, mat, cyl, piece, mergeStatic, torus, type Piece } from "../shared/kit";
import { stick } from "./seats";
import { along, bead, pad, piping, roundRect, soft, softSlab, spun } from "./swing";

type V3 = [number, number, number];
const AXLE_Y = 0.4, TILT = 0.185, HIP_X = 1.16, HALF = 1.44, T = 0.07;
const B = 0.068;                             // the board's middle lies this far above the axle
const PAD_TOP = B + T / 2 + 0.066;               // seat surface above the axle
const END_X = 1.25;                          // where the end meets its buffer, measured on the board

/** Half width of the board at x: slim waist, wide paddles, round ends. */
function board(): THREE.BufferGeometry {
  const s = new THREE.Shape(), W = 0.27, w = 0.15;
  s.moveTo(-0.34, w);
  s.lineTo(0.34, w);
  s.bezierCurveTo(0.5, w, 0.5, W, 0.72, W);
  s.lineTo(1.18, W); s.bezierCurveTo(1.34, W, HALF, 0.17, HALF, 0); s.bezierCurveTo(HALF, -0.17, 1.34, -W, 1.18, -W);
  s.lineTo(0.72, -W); s.bezierCurveTo(0.5, -W, 0.5, -w, 0.34, -w);
  s.lineTo(-0.34, -w);
  s.bezierCurveTo(-0.5, -w, -0.5, -W, -0.72, -W);
  s.lineTo(-1.18, -W); s.bezierCurveTo(-1.34, -W, -HALF, -0.17, -HALF, 0); s.bezierCurveTo(-HALF, 0.17, -1.34, W, -1.18, W);
  s.lineTo(-0.72, W); s.bezierCurveTo(-0.5, W, -0.5, w, -0.34, w);
  for (const d of [-1, 1]) {                 // the leg openings
    const h = new THREE.Path(), a = 0.665, b = 0.985, hw = 0.19, r = 0.09, X = (x: number) => d * x;
    h.moveTo(X(a + r), -hw); h.lineTo(X(b - r), -hw); h.quadraticCurveTo(X(b), -hw, X(b), -hw + r); h.lineTo(X(b), hw - r); h.quadraticCurveTo(X(b), hw, X(b - r), hw);
    h.lineTo(X(a + r), hw); h.quadraticCurveTo(X(a), hw, X(a), hw - r); h.lineTo(X(a), -hw + r); h.quadraticCurveTo(X(a), -hw, X(a + r), -hw);
    s.holes.push(h);
  }
  return softSlab(s, T, 0.02, 4, "round");
}

function mover(): THREE.Group {
  const g = new THREE.Group(), oak = mat("oak", "satin"), honey = mat("honey", "satin"), cream = mat("cream"), brass = mat("brass", "metal"), cloth = mat("apricot", "fabric");
  put(g, board(), oak);
  // hub under the waist, with the axle through it, and a round-ended saddle that ties it to the board
  put(g, spun([[0.04, -0.17], [0.072, -0.17], [0.084, -0.15], [0.084, 0.15], [0.072, 0.17], [0.04, 0.17]], 12), honey, { at: [0, -B, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, softSlab(roundRect(0.44, 0.2, 0.095), 0.034, 0.012, 4, "none"), honey, { at: [0, T / 2 + 0.012, 0] });
  for (const x of [-0.13, 0.13]) put(g, bead(0.024), brass, { at: [x, T / 2 + 0.029, 0], scale: [1, 0.55, 1], shadow: false });
  const lipY = T / 2 + 0.13, lipX = (z: number) => HIP_X + 0.245 - 1.6 * z * z;
  for (const d of [-1, 1]) {
    // plump saddle pad behind the opening with a piped seam, a low curved lip at the back
    put(g, pad(0.35, 0.078, 0.45, 16), cloth, { at: [d * (HIP_X + 0.03), T / 2 - 0.006, 0] }); put(g, piping(0.354, 0.454, 0.0105, 16), cream, { at: [d * (HIP_X + 0.03), T / 2 + 0.018, 0], shadow: false });
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-0.2, -0.11, 0, 0.11, 0.2].map((z) => new THREE.Vector3(d * lipX(z), lipY, z))), 8, 0.028, 6), honey);
    for (const z of [-0.2, 0.2]) put(g, bead(0.032), honey, { at: [d * lipX(z), lipY, z] });
    for (const z of [-0.12, 0.12]) along(g, cyl(0.016, 0.019, 0.13, 6, true).clone().translate(0, 0.065, 0), honey, [d * (HIP_X + 0.219), T / 2 - 0.004, z], [d * lipX(z), lipY, z]);
    // loop handle in front of the knees: cream steel hoop, coloured grips
    const hx = 0.585, lean = 0.19, h = 0.37, hw = 0.2;
    const loop: V3[] = [[0, 0, -hw * 0.8], [0.25, h * 0.4, -hw * 0.95], [0.7, h * 0.86, -hw], [1, h, -hw * 0.66], [1, h, 0], [1, h, hw * 0.66], [0.7, h * 0.86, hw], [0.25, h * 0.4, hw * 0.95], [0, 0, hw * 0.8]];
    put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop.map(([k, y, z]) => new THREE.Vector3(d * (hx + lean * k), T / 2 + y, z)), false, "centripetal"), 18, 0.0215, 5), cream);
    for (const z of [-1, 1]) {
      put(g, spun([[0.021, -0.062], [0.035, -0.05], [0.035, 0.05], [0.021, 0.062]], 8), cloth, { at: [d * (hx + lean), T / 2 + h, z * 0.082], rot: [Math.PI / 2, 0, 0] });
      put(g, spun([[0.04, -0.002], [0.034, 0.018], [0.02, 0.022]], 9), brass, { at: [d * hx, T / 2, z * hw * 0.8], shadow: false });
    }
    // rubber shoe under the end, meets the buffer
    put(g, stick(0.2, 0.03, 0.26, 0.01), cream, { at: [d * END_X, -T / 2 - 0.008, 0] });
  }
  g.children.forEach((c) => (c.position.y += B));
  return g;
}

function base(g: THREE.Group) {
  const honey = mat("honey", "satin"), cream = mat("cream"), brass = mat("brass", "metal");
  // foot plate and two rounded cheeks holding the axle
  const plate = new THREE.Shape(); plate.absellipse(0, 0, 0.42, 0.33, 0, Math.PI * 2, false, 0);
  put(g, softSlab(plate, 0.05, 0.02, 13, "none"), cream, { at: [0, 0.025, 0] });
  const c = new THREE.Shape(), top = AXLE_Y - 0.035;
  c.moveTo(-0.26, 0); c.bezierCurveTo(-0.17, 0.05, -0.12, top - 0.14, -0.1, top - 0.02); c.absarc(0, top, 0.1, Math.PI, 0, true); c.bezierCurveTo(0.12, top - 0.14, 0.17, 0.05, 0.26, 0); c.closePath();
  const cheek = soft(c, 0.066, 0.02, 5, "flat");
  for (const z of [-1, 1]) {
    put(g, cheek, honey, { at: [0, 0.035, z * 0.205], rot: [0, z < 0 ? Math.PI : 0, 0] });
    put(g, torus(0.052, 0.013, 4, 12), brass, { at: [0, AXLE_Y, z * 0.238], shadow: false });
    put(g, spun([[0.042, 0], [0.036, 0.018], [0, 0.028]], 10), brass, { at: [0, AXLE_Y, z * 0.236], rot: [z * Math.PI / 2, 0, 0], shadow: false });
  }
  put(g, cyl(0.03, 0.03, 0.34, 8, true), brass, { at: [0, AXLE_Y, 0], rot: [Math.PI / 2, 0, 0] });
  // buffers: a cream foot like the plate in the middle, and a sky rubber bellows whose top meets the shoe at the low end
  const bx = END_X * Math.cos(TILT), by = AXLE_Y - END_X * Math.sin(TILT) + (B - T / 2 - 0.023) * Math.cos(TILT) - 0.012;
  const foot = spun([[0.172, 0], [0.166, 0.022], [0.146, 0.034], [0.08, 0.036]], 16), rubber = spun([[0.096, 0.03], [0.13, 0.056], [0.13, 0.072], [0.1, 0.094], [0.12, 0.118], [0.112, by - 0.018], [0.082, by], [0, by]], 14);
  for (const d of [-1, 1]) { put(g, foot, cream, { at: [d * bx, 0, 0] }); put(g, rubber, mat("sky", "satin"), { at: [d * bx, 0, 0] }); }
}

/** Seesaw along X. animate(k, t): k 0 rests with the left end down, k 1 is ready for riders: level until userData.rock grows, then
    it rocks with a soft push off at each end. */
export function buildSeesaw(): Piece {
  const g = new THREE.Group(); base(g);
  const m = mover(); mergeStatic(m); m.name = "mv-seesaw"; m.position.set(0, AXLE_Y, 0); g.add(m);
  mergeStatic(g);
  const mounts: Record<string, THREE.Object3D> = {};
  for (const d of [-1, 1]) { const o = new THREE.Object3D(); o.position.set(d * HIP_X, PAD_TOP, 0); o.rotation.y = -d * Math.PI / 2; m.add(o); mounts[d < 0 ? "seesaw-l" : "seesaw-r"] = o; }
  g.userData.mounts = mounts;
  g.userData.rock = 0;
  const animate = (k: number, t: number) => {
    // dwell at the ends, quick through the middle, a small settle on the buffer
    const s = Math.sin(t * 1.9 + Math.PI / 2), rock = Math.sin((Math.PI / 2) * s) * (1 - 0.05 * Math.pow(Math.abs(Math.cos(t * 1.9 + Math.PI / 2)), 8));
    m.rotation.z = TILT * ((1 - k) + k * rock * (g.userData.rock as number));
  };
  animate(0, 0);
  const anchor = (d: number, name: string) => ({
    name, at: [d * HIP_X, AXLE_Y + PAD_TOP, 0] as V3, // they get on while it is level
    facing: -d * Math.PI / 2, pose: "sit" as const, approach: [d * HIP_X, 0.72] as [number, number],
  });
  return piece("seesaw", g, { label: "蹺蹺板", footprint: [2.95, 0.7], height: 1.1, anchors: [anchor(-1, "seesaw-l"), anchor(1, "seesaw-r")] }, animate);
}
