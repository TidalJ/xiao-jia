/* 回收桶: general waste and recycling as a pair on a low oak stand. */
import * as THREE from "three";
import { mat, put, cyl, lathe, piece, type ColorName, type Piece } from "./lod";
import { anchor, ease, finish, leg, mover, rnd } from "./util";
import { loft, type Ring } from "./lunch-shapes";

const S = (c: ColorName) => mat(c, "satin");
type P2 = [number, number];
const plate = (pts: P2[], d: number) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false }); return g; };

/** One of the three arrows of the recycling sign (unit size): up one side, over the flattened corner, down to its head. */
function chasing(turn: number): P2[] {
  const top: P2 = [0, 1], s60 = Math.sin(Math.PI / 3), up: P2 = [0.5, s60], dn: P2 = [0.5, -s60], w = 0.17;
  const on = (d: P2, l: number): P2 => [top[0] + d[0] * l, top[1] + d[1] * l], line = [on(up, -0.8), on(up, -0.27), on(dn, 0.27), on(dn, 0.44)], tip = on(dn, 0.88);
  const nrm = (a: P2, b: P2): P2 => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [-y / l, x / l]; };
  const side = (o: number) => line.map((p, i): P2 => { const n1 = nrm(line[Math.max(0, i - 1)]!, line[Math.max(1, i)]!), n2 = nrm(line[Math.min(2, i)]!, line[Math.min(3, i + 1)]!), m: P2 = [n1[0] + n2[0], n1[1] + n2[1]], k = (2 * o) / (m[0] ** 2 + m[1] ** 2); return [p[0] + m[0] * k, p[1] + m[1] * k]; });
  const l = side(w), r = side(-w), e = line[3]!, n = nrm(line[2]!, e), c = Math.cos(turn), s = Math.sin(turn);
  return [...l, [e[0] + n[0] * 0.37, e[1] + n[1] * 0.37] as P2, tip, [e[0] - n[0] * 0.37, e[1] - n[1] * 0.37] as P2, ...r.reverse()].map(([x, y]): P2 => [x * c - y * s, x * s + y * c]);
}
/** Crumpled sheet of paper: a ball with pressed-in facets. */
function paperBall(r: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const h = Math.round(p.getX(i) * 900) + Math.round(p.getY(i) * 1700) * 3 + Math.round(p.getZ(i) * 1300) * 7, k = 0.8 + 0.3 * rnd(h, seed); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
}
function bottle(p: THREE.Object3D): void {
  put(p, lathe([[0, -0.075], [0.026, -0.075], [0.031, -0.066], [0.031, -0.02], [0.027, -0.008], [0.031, 0.004], [0.03, 0.028], [0.013, 0.056], [0.0125, 0.068]], 12), S("sky")); put(p, cyl(0.0165, 0.0165, 0.02, 10), S("apricot"), { at: [0, 0.073, 0] });
}

export function buildBins(): Piece {
  const g = new THREE.Group(), oak = S("oak"), dark = S("charcoal"), DECK = 0.092, RIM = 0.492, Z = 0.018, X = 0.215;
  // stand: a thick rounded board on four short splayed legs
  put(g, loft([{ w: 0.85, d: 0.33, r: 0.09, y: 0.06 }, { w: 0.875, d: 0.355, r: 0.1, y: 0.068 }, { w: 0.875, d: 0.355, r: 0.1, y: 0.084 }, { w: 0.86, d: 0.34, r: 0.094, y: DECK }], 6), oak, { at: [0, 0, 0.004] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) leg(g, oak, [x * 0.36, 0.066, z * 0.115], [x * 0.392, 0.0085, z * 0.142], 0.022, 0.015, 9);

  const bin = (x: number, body: ColorName, lidColor: ColorName, name: string) => {
    const b = new THREE.Group(); b.position.set(x, 0, Z); g.add(b);
    const at = (w: number, y: number, r: number): Ring => ({ w, d: w - 0.055, r, y });
    put(b, loft([at(0.318, DECK - 0.004, 0.085), at(0.33, DECK + 0.012, 0.092), at(0.352, 0.32, 0.105), at(0.366, RIM - 0.022, 0.112)], 6, false, false), S(body));
    put(b, loft([at(0.366, RIM - 0.022, 0.112), at(0.378, RIM - 0.018, 0.118), at(0.378, RIM - 0.003, 0.118), at(0.368, RIM, 0.113), at(0.336, RIM, 0.1), at(0.326, RIM - 0.012, 0.095), at(0.312, 0.34, 0.088)], 6, false), dark);
    // pedal in front, hinge block behind
    const pedal = mover(b, `pedal-${name}`, [0, DECK + 0.03, 0.125]); put(pedal, loft([{ w: 0.084, d: 0.075, r: 0.02, y: -0.007, z: 0.038 }, { w: 0.09, d: 0.08, r: 0.024, y: 0, z: 0.038 }, { w: 0.084, d: 0.074, r: 0.02, y: 0.007, z: 0.038 }], 3), dark);
    put(b, cyl(0.013, 0.013, 0.13, 10), dark, { at: [0, RIM + 0.006, -0.158], rot: [0, 0, Math.PI / 2] });
    const lid = mover(b, `lid-${name}`, [0, RIM + 0.004, -0.158]), LZ = 0.158, on = (w: number, y: number, r: number): Ring => ({ w, d: w - 0.055, r, y, z: LZ });
    put(lid, loft([on(0.31, 0.012, 0.09), on(0.33, 0.001, 0.1), on(0.362, 0.001, 0.112), on(0.372, 0.008, 0.117), on(0.372, 0.022, 0.117), on(0.36, 0.036, 0.112), on(0.315, 0.05, 0.095), on(0.21, 0.063, 0.07), on(0.1, 0.067, 0.02)], 6), S(lidColor));
    put(lid, loft([{ w: 0.09, d: 0.05, r: 0.018, y: 0.01, z: LZ + 0.165 }, { w: 0.096, d: 0.056, r: 0.022, y: 0.016, z: LZ + 0.165 }, { w: 0.09, d: 0.05, r: 0.018, y: 0.0225, z: LZ + 0.165 }], 3), S(lidColor));
    return { b, lid, pedal };
  };
  const waste = bin(-X, "linen", "charcoal", "waste"), rec = bin(X, "denim", "denim", "recycle");
  // signs lie on the front, which leans back a little less than the wall behind them
  const sign = (b: THREE.Group, y: number) => { const s = new THREE.Group(); s.position.set(0, y, 0.139 + ((y - 0.104) / 0.216) * 0.011); s.rotation.x = 0.05; b.add(s); return s; };
  const sr = sign(rec.b, 0.305); for (let i = 0; i < 3; i++) put(sr, plate(chasing((-i * Math.PI * 2) / 3), 0.05), S("porcelain"), { scale: [0.092, 0.092, 0.12], shadow: false });
  const sw = sign(waste.b, 0.325), ico = (pts: P2[]) => put(sw, plate(pts, 0.006), dark, { shadow: false });
  ico([[-0.036, -0.056], [0.036, -0.056], [0.046, 0.028], [-0.046, 0.028]]); ico([[-0.054, 0.036], [0.054, 0.036], [0.054, 0.048], [-0.054, 0.048]]); ico([[-0.018, 0.05], [0.018, 0.05], [0.014, 0.062], [-0.014, 0.062]]);
  for (const x of [-0.018, 0, 0.018]) put(sw, plate([[x * 0.9 - 0.0035, -0.044], [x * 0.9 + 0.0035, -0.044], [x + 0.0035, 0.016], [x - 0.0035, 0.016]], 0.009), S("linen"), { shadow: false });

  // what is already in the recycling bin, and the two things that fly in
  const heap = mover(rec.b, "heap", [0, 0.37, 0]), paper = S("porcelain");
  put(heap, paperBall(0.055, 1), paper, { at: [-0.07, 0.02, -0.05] }); put(heap, paperBall(0.05, 2), paper, { at: [0.075, 0.015, 0.055] }); put(heap, paperBall(0.045, 5), S("butter"), { at: [-0.005, 0.0, 0.07] });
  put(heap, new THREE.BoxGeometry(0.13, 0.09, 0.08), oak, { at: [0.06, -0.005, -0.055], rot: [0.25, 0.5, 0.35] }); put(heap, lathe([[0, -0.05], [0.028, -0.05], [0.032, -0.043], [0.032, 0.043], [0.027, 0.05], [0.025, 0.046], [0, 0.046]], 12), S("rose"), { at: [-0.085, 0.01, 0.06], rot: [1.2, 0, 0.6] });
  const ball = mover(rec.b, "ball", [0, 0.44, 0]), pet = mover(rec.b, "bottle", [0, 0.45, 0]); ball.visible = pet.visible = false; put(ball, paperBall(0.054, 3), paper); bottle(pet);
  finish(g);

  // flight: a bow from the thrower's hand into the bin, then one small bounce
  const from = new THREE.Vector3(-0.05, 0.98, 0.52), via = new THREE.Vector3(0, 1.12, 0.08), fly = [{ m: ball, start: 0.1, to: new THREE.Vector3(-0.035, 0.437, 0.0), spin: [7, 3, 1.5], rest: [0.4, 0.2, 0.9] }, { m: pet, start: 0.95, to: new THREE.Vector3(0.055, 0.452, 0.01), spin: [-9, 0, 1], rest: [0.5, 0.3, -1.15] }] as const, DUR = 0.72;
  const a = new THREE.Vector3(), c = new THREE.Vector3(); let last = 0, clock = 0;
  return piece("bins", g, { label: "回收桶", footprint: [0.88, 0.4], height: 0.6, anchors: [anchor("use", "stand", [X, 0, 0.52], Math.PI, [X, 0.82])] },
    (k, t) => {
      const dt = THREE.MathUtils.clamp(t - last, 0, 0.1); last = t; if (k < 0.04) clock = 0; else if (k > 0.75) clock += dt;
      rec.pedal.rotation.x = 0.2 * ease(Math.min(1, k * 2.5));
      let thump = 0;
      for (const f of fly) {
        const s = (clock - f.start) / DUR, u = THREE.MathUtils.clamp(s, 0, 1), q = u * (0.55 + 0.45 * u), after = clock - f.start - DUR;
        const hop = after > 0 && after < 0.32 ? Math.sin((after / 0.32) * Math.PI) * 0.028 : 0; if (after > 0) thump += Math.exp(-after * 7) * Math.sin(after * 26);
        a.copy(from).lerp(via, q); c.copy(via).lerp(f.to, q); f.m.position.copy(a.lerp(c, q)); f.m.position.y += hop;
        const left = 1 - ease(u); f.m.rotation.set(f.rest[0] + f.spin[0] * left, f.rest[1] + f.spin[1] * left, f.rest[2] + f.spin[2] * left);
        f.m.scale.setScalar(Math.max(0.001, Math.min(1, u * 9)) * (u < 1 ? THREE.MathUtils.smoothstep(k, 0.3, 0.7) || 0.001 : 1)); f.m.visible = s > 0;
      }
      heap.position.y = 0.37 - thump * 0.012;
      const j = Math.min(1, k) - 1, o = Math.max(0, 1 + 2 * j ** 3 + j ** 2); rec.lid.rotation.x = -1.42 * o + thump * 0.035 * o; // swings a touch too far, then settles
    });
}
