/* The snack cart: popcorn, lemonade and sweets under a scalloped awning. Guests in front (+Z), the vendor behind. */
import * as THREE from "three";
import { atOnce } from "./types";
import { C, mat, put, rbox, cyl, torus, piece, mergeStatic, type ColorName, type Piece } from "../shared/kit";
import { cull, cushion, ribbon, stick, tube } from "./seats";
import { awningLining, awningPanel, bead, roundRect, soft, spun } from "./swing";

type P3 = [number, number, number];
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** One popped corn: a round lobe with smaller ones bursting out of it, 28 or 36 triangles, shaded round. */
function puffGeo(seed: number, lobes = 2): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], v = new THREE.Vector3(), turn = new THREE.Euler(r() * 3, r() * 3, r() * 3);
  for (let i = 0; i < lobes; i++) {
    const a = i * 2.3 + r() * 0.6, rad = i ? 0.7 + r() * 0.14 : 0.88, c = i ? new THREE.Vector3(Math.cos(a) * 0.62, 0.18 + r() * 0.42, Math.sin(a) * 0.62) : new THREE.Vector3(0, -0.12, 0);
    const g = i ? new THREE.OctahedronGeometry(rad, 0) : new THREE.IcosahedronGeometry(rad, 0), p = g.attributes.position!;
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyEuler(turn); pos.push(v.x + c.x, v.y + c.y, v.z + c.z); v.normalize(); nor.push(v.x, v.y, v.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
/** Closed end of the awning, along X: n strips from the arch `top` down into round scallops, a little thick, front +Z. One geometry per colour, taking turns. */
function valance(n: number, w: number, flap: number, drop: number, which: 0 | 1, top: (x: number) => number, thick = 0.018, K = 7): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], sw = w / n;
  const quad = (a: P3, b: P3, c: P3, d: P3, m: P3) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) nor.push(...m); };
  for (let i = which; i < n; i += 2) { const x = -w / 2 + (i + 0.5) * sw, at = (j: number): [number, number] => { const a = Math.PI * (1 - j / K); return [x + (Math.cos(a) * sw) / 2, -flap - Math.sin(a) * drop]; };
    for (let j = 0; j < K; j++) { const [x0, y0] = at(j), [x1, y1] = at(j + 1), z = thick / 2, l = Math.hypot(x1 - x0, y1 - y0);
      quad([x0, y0, z], [x1, y1, z], [x1, top(x1), z], [x0, top(x0), z], [0, 0, 1]); quad([x1, y1, -z], [x0, y0, -z], [x0, top(x0), -z], [x1, top(x1), -z], [0, 0, -1]); quad([x0, y0, -z], [x1, y1, -z], [x1, y1, z], [x0, y0, z], [(y1 - y0) / l, -(x1 - x0) / l, 0]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

/** Popcorn box with real pleats: upright strips in two colours, flaring to a zigzag rim. */
function popBox(parent: THREE.Object3D, at: P3, h: number, ry: number, puffs: THREE.BufferGeometry[], corn: THREE.Material, seed: number) {
  const g = new THREE.Group(); g.position.set(...at); g.rotation.y = ry; parent.add(g);
  const b = h * 0.3, t = h * 0.42, strips = 3;
  for (let s = 0; s < 4; s++) {
    const side = new THREE.Group(); side.rotation.y = (s * Math.PI) / 2; g.add(side);
    for (let c = 0; c < 2; c++) {
      const pos: number[] = [];
      for (let i = 0; i < strips; i++) if (i % 2 === c) {
        const u0 = (i / strips) * 2 - 1, u1 = ((i + 1) / strips) * 2 - 1, um = (u0 + u1) / 2, top = h * 0.95, tip = h * 1.06;
        const A = [u0 * b, 0, b], B = [u1 * b, 0, b], D = [u0 * t, top, t], E = [u1 * t, top, t], F = [um * t * 1.02, tip, t * 1.03];
        pos.push(...A, ...B, ...E, ...A, ...E, ...D, ...D, ...E, ...F, ...B, ...A, ...E, ...E, ...A, ...D, ...E, ...D, ...F);
      }
      const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); q.computeVertexNormals(); q.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      put(side, q, mat(c ? "cream" : "rose", "satin"));
    }
  }
  const r = rng(seed);
  for (let i = 0; i < 5; i++) { const a = i * 1.57 + 0.78, d = i < 4 ? t * 0.56 : 0; put(g, puffs[i % puffs.length]!, i % 2 ? corn : mat("cream", "satin"), { at: [Math.cos(a) * d, h * (i < 4 ? 0.98 : 1.13), Math.sin(a) * d], rot: [r() * 0.8 - 0.4, r() * 6, 0], scale: h * 0.175 }); }
}

/** Paper cup with a domed lid and a bent straw. */
function cupOf(parent: THREE.Object3D, at: P3, h: number, sleeve: ColorName, straw: ColorName) {
  const [x, y, z] = at, m = mat("cream", "satin");
  put(parent, spun([[h * 0.26, 0], [h * 0.36, h * 0.98]], 10), m, { at });
  put(parent, spun([[h * 0.306, h * 0.24], [h * 0.354, h * 0.7]], 10), mat(sleeve, "satin"), { at, shadow: false });
  put(parent, spun([[h * 0.35, h * 0.95], [h * 0.42, h * 0.98], [h * 0.38, h * 1.1], [h * 0.2, h * 1.2], [0, h * 1.22]], 10), m, { at });
  put(parent, tube([[x, y + h * 1.1, z], [x + h * 0.02, y + h * 1.48, z], [x + h * 0.08, y + h * 1.6, z], [x + h * 0.28, y + h * 1.66, z]], h * 0.05, 5, 4), mat(straw, "satin"));
}

export function buildSnackCart(): Piece { return atOnce(growSnackCart()); }
/** The same in short steps. */
export function* growSnackCart(): Generator<void, Piece> {
  const g = new THREE.Group();
  const cream = mat("cream", "satin"), rose = mat("rose", "satin"), wood = mat("walnut", "satin"), brass = mat("brass", "metal");
  /* what glows at night gets its own copy, so the rest of the park stays as it is */
  const corn = mat("butter", "matte").clone(); corn.name = "popcorn"; corn.color.set(C.cream).lerp(new THREE.Color(C.butter), 0.88); corn.emissive.set("#ffb45e"); corn.emissiveIntensity = 0.12;
  const pane2 = mat("glass", "glass").clone(); pane2.name = "cart-case"; pane2.emissive.set("#ffb45e"); pane2.emissiveIntensity = 0;
  const lamp = mat("glowWarm", "glow").clone(); lamp.name = "cart-lamp";

  /* ---- body: a soft tub with inset panels ---- */
  const BX = 0.02, BW = 1.42, BD = 0.6;
  put(g, cull(cushion(BW, 0.52, BD, { r: 0.085, puff: 0.012, m: 2, mz: 1 }), (_x, y) => y < -0.24 || y > 0.24), cream, { at: [BX, 0.63, 0] });
  put(g, rbox(BW - 0.12, 0.05, BD - 0.08, 0.02, 1), wood, { at: [BX, 0.355, 0] });
  const pane = new THREE.Shape(), pw = 0.27, ph = 0.15, pr = 0.05;
  pane.moveTo(-pw + pr, -ph); pane.lineTo(pw - pr, -ph); pane.quadraticCurveTo(pw - pr, -ph + pr, pw, -ph + pr); pane.lineTo(pw, ph - pr); pane.quadraticCurveTo(pw - pr, ph - pr, pw - pr, ph); pane.lineTo(-pw + pr, ph); pane.quadraticCurveTo(-pw + pr, ph - pr, -pw, ph - pr); pane.lineTo(-pw, -ph + pr); pane.quadraticCurveTo(-pw + pr, -ph + pr, -pw + pr, -ph);
  const paneG = soft(pane, 0.024, 0.009, 2, "none"), rim = tube(pane.getSpacedPoints(28).slice(0, -1).map((p) => [p.x * 1.04, p.y * 1.07, 0] as P3), 0.0085, 28, 3, true);
  for (const s of [1, -1]) { put(g, paneG, rose, { at: [-0.3, 0.655, s * 0.312], rot: [0, s < 0 ? Math.PI : 0, 0] }); put(g, rim, brass, { at: [-0.3, 0.655, s * 0.314], shadow: false }); }

  /* ---- counter ---- */
  const TOP = 0.95;
  put(g, rbox(1.56, 0.055, 0.76, 0.025, 1), wood, { at: [BX, TOP - 0.028, 0] });
  /* brass rail along the front edge */
  put(g, cyl(0.011, 0.011, 1.4, 6, true), brass, { at: [BX, TOP + 0.075, 0.345], rot: [0, 0, Math.PI / 2] });
  for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) { put(g, cyl(0.008, 0.012, 0.075, 5, true), brass, { at: [BX + x, TOP + 0.037, 0.345] }); }
  for (const x of [-0.7, 0.7]) put(g, bead(0.021), brass, { at: [BX + x, TOP + 0.077, 0.345] });

  /* ---- wheels ---- */
  const wheel = (x: number, z: number, r: number, spokes: number, thick: number) => {
    const w = new THREE.Group(); w.position.set(x, r + thick * 0.0, z); g.add(w);
    put(w, torus(r - thick, thick, 5, r > 0.2 ? 21 : 12), wood); if (r > 0.2) put(w, torus(r - thick * 2.02, thick * 0.42, 3, 20), brass, { shadow: false });
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2; put(w, cyl(thick * 0.42, thick * 0.62, r - thick * 2, 4, true), cream, { at: [Math.sin(a) * (r - thick) * 0.5, Math.cos(a) * (r - thick) * 0.5, 0], rot: [0, 0, -a] }); }
    put(w, spun([[thick * 1.9, -thick], [thick * 1.75, thick], [thick * 0.6, thick * 1.15]], 10), rose, { rot: [(Math.sign(z) * Math.PI) / 2, 0, 0] });
    put(w, bead(thick * 1.2), brass, { at: [0, 0, Math.sign(z) * thick * 1.05], scale: [1, 1, 0.7] });
  };
  for (const s of [1, -1]) {
    wheel(0.31, s * 0.365, 0.345, 9, 0.031);
    wheel(-0.52, s * 0.31, 0.15, 5, 0.021);
    put(g, ribbon(Array.from({ length: 11 }, (_, i) => { const a = 0.16 + (i / 10) * (Math.PI - 0.32); return [Math.cos(a) * 0.386, Math.sin(a) * 0.386] as [number, number]; }), 0.12, 0.016, { steps: 9, sag: (u) => -0.012 * (1 - u * u) }), rose, { at: [0.31, 0.345, s * 0.352], rot: [0, Math.PI / 2, 0] });
  }
  put(g, cyl(0.022, 0.022, 0.7, 6, true), brass, { at: [0.31, 0.345, 0], rot: [Math.PI / 2, 0, 0] });
  put(g, cyl(0.016, 0.016, 0.6, 5, true), brass, { at: [-0.52, 0.15, 0], rot: [Math.PI / 2, 0, 0] });
  for (const z of [-0.22, 0.22]) put(g, tube([[-0.44, 0.36, z], [-0.47, 0.27, z], [-0.52, 0.15, z]], 0.018, 3, 4), brass);

  /* ---- push handle ---- */
  for (const z of [-0.23, 0.23]) put(g, tube([[-0.62, 0.72, z], [-0.76, 0.73, z], [-0.85, 0.79, z], [-0.9, 0.9, z]], 0.017, 7, 5), brass);
  put(g, cyl(0.026, 0.026, 0.52, 9, true), wood, { at: [-0.9, 0.905, 0], rot: [Math.PI / 2, 0, 0] });
  for (const z of [-0.265, 0.265]) put(g, bead(0.036), brass, { at: [-0.9, 0.905, z] });

  yield;
  /* ---- popcorn case ---- */
  const CX = -0.31, CW = 0.72, CD = 0.5, CH = 0.6, CB = TOP + 0.09;
  put(g, rbox(CW + 0.05, 0.09, CD + 0.05, 0.03, 1), rose, { at: [CX, TOP + 0.045, 0] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, cyl(0.013, 0.013, CH, 5, true), brass, { at: [CX + sx * (CW / 2 - 0.012), CB + CH / 2, sz * (CD / 2 - 0.012)] });
  for (const s of [-1, 1]) { put(g, new THREE.BoxGeometry(CW - 0.03, CH, 0.008), pane2, { at: [CX, CB + CH / 2, s * (CD / 2 - 0.012)], shadow: false }); put(g, new THREE.BoxGeometry(0.008, CH, CD - 0.03), pane2, { at: [CX + s * (CW / 2 - 0.012), CB + CH / 2, 0], shadow: false }); }
  put(g, rbox(CW + 0.05, 0.05, CD + 0.05, 0.022, 1), rose, { at: [CX, CB + CH + 0.02, 0] });
  put(g, cull(cushion(CW - 0.1, 0.09, CD - 0.1, { r: 0.04, swell: 0.05, c: 1, m: 2, mz: 2 }), (_x, y) => y < -0.02), cream, { at: [CX, CB + CH + 0.07, 0] });
  put(g, spun([[0.035, 0], [0.018, 0.02], [0.034, 0.045], [0.02, 0.075], [0, 0.085]], 8), brass, { at: [CX, CB + CH + 0.155, 0] });
  /* lamp under the roof and the tipping kettle */
  put(g, stick(CW - 0.2, 0.022, 0.09, 0.008), lamp, { at: [CX, CB + CH - 0.022, 0.12], shadow: false });
  const kettle = new THREE.Group(); kettle.position.set(CX + 0.08, CB + 0.4, -0.02); kettle.rotation.z = 0.34; g.add(kettle);
  put(kettle, spun([[0, -0.09], [0.075, -0.085], [0.115, -0.045], [0.12, 0.02], [0.104, 0.06], [0.114, 0.07], [0.06, 0.096], [0, 0.102]], 12), brass);
  put(kettle, bead(0.022), wood, { at: [0, 0.112, 0] });
  put(kettle, cyl(0.009, 0.009, CW - 0.06, 4, true), brass, { rot: [0, 0, Math.PI / 2 - 0.34], at: [-0.075, 0.03, 0] });
  for (const s of [-1, 1]) put(g, tube([[CX + 0.08 + s * 0.15, CB + 0.4, -0.02], [CX + 0.08 + s * 0.15, CB + 0.5, -0.02], [CX + 0.08 + s * 0.1, CB + CH, -0.02]], 0.0085, 5, 4), brass);

  /* ---- the heap: a mound with popped corn all over it ---- */
  const puffs = [puffGeo(7), puffGeo(23, 3), puffGeo(91)], rand = rng(4242);
  const hx = (CW - 0.06) / 2, hz = (CD - 0.06) / 2, level = (x: number, z: number) => 0.09 + 0.15 * Math.max(0, 1 - Math.hypot((x + 0.1) / (hx * 1.35), z / (hz * 1.5)));
  const mound = new THREE.PlaneGeometry(hx * 2 - 0.02, hz * 2 - 0.04, 5, 3); mound.rotateX(-Math.PI / 2);
  for (let i = 0; i < mound.attributes.position!.count; i++) { const p = mound.attributes.position!; p.setY(i, level(p.getX(i), p.getZ(i)) - 0.02 + (rand() - 0.5) * 0.02); }
  mound.computeVertexNormals(); put(g, mound, corn, { at: [CX, CB, 0] });
  put(g, new THREE.BoxGeometry(hx * 2 - 0.03, 0.08, hz * 2 - 0.05), corn, { at: [CX, CB + 0.04, 0], shadow: false });
  /* white and buttery kernels mixed, one row pressed against the front glass so that no bare edge shows */
  const kernel = (n: number, x: number, y: number, z: number, k: number) => put(g, puffs[n % 3]!, n % 5 < 2 ? cream : corn, { at: [CX + x, CB + y, z], rot: [(rand() - 0.5) * 1.2, rand() * 6, (rand() - 0.5) * 1.2], scale: k + rand() * 0.01, shadow: false });
  const NX = 8, NZ = 4;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = (((i + 0.5 + (j % 2 ? 0.25 : -0.25)) / NX) * 2 - 1) * hx * 0.93 + (rand() - 0.5) * 0.02, z = (((j + 0.5) / NZ) * 2 - 1) * hz * 0.9 + (rand() - 0.5) * 0.02;
    kernel(i * 3 + j * 2, x, level(x, z) + rand() * 0.016, z, 0.039);
  }
  for (const [s, n] of [[1, 8], [-1, 6]] as const) for (let i = 0; i < n; i++) kernel(i * 2 + 1, (((i + 0.5) * 2) / n - 1) * hx * 0.95, 0.032 + (i % 2) * 0.03, s * (hz - 0.012), 0.033);
  const pop = new THREE.Group(); pop.name = "mv-pop"; pop.position.set(CX, CB, 0); g.add(pop);
  const pops = Array.from({ length: 8 }, (_, i) => ({ x: (rand() - 0.6) * hx * 1.2, z: (rand() - 0.5) * hz * 1.4, ph: i / 8 + rand() * 0.05, h: 0.14 + rand() * 0.14 }));
  const flying = new THREE.InstancedMesh(puffs[0]!, corn, pops.length), one = new THREE.Object3D(); flying.frustumCulled = false; pop.add(flying);

  yield;
  /* ---- drinks, boxes and sweets on the right ---- */
  const R = 0.52; // lemonade urn
  const U: P3 = [R + 0.11, TOP, -0.13];
  put(g, spun([[0.1, 0], [0.1, 0.03], [0.085, 0.045], [0, 0.046]], 12), brass, { at: U });
  put(g, spun([[0.1, 0], [0.11, 0.2], [0, 0.201]], 12), rose, { at: [U[0], TOP + 0.05, U[2]] });
  put(g, spun([[0.106, 0.045], [0.125, 0.065], [0.13, 0.31], [0.118, 0.34]], 12), pane2, { at: U, shadow: false });
  put(g, spun([[0.126, 0.335], [0.136, 0.35], [0.06, 0.395], [0.016, 0.405], [0.032, 0.435], [0, 0.45]], 12), brass, { at: U });
  put(g, tube([[U[0], TOP + 0.085, -0.02], [U[0], TOP + 0.09, 0.04], [U[0], TOP + 0.06, 0.055]], 0.013, 4, 4), brass); put(g, stick(0.05, 0.012, 0.014, 0.004), wood, { at: [U[0], TOP + 0.112, 0.02] });
  for (let i = 0; i < 3; i++) put(g, cyl(0.036, 0.036, 0.012, 9), mat("sage", "satin"), { at: [U[0] + Math.cos(i * 2.2) * 0.056, TOP + 0.255 + i * 0.01, U[2] + Math.sin(i * 2.2) * 0.05], rot: [0.5 - i * 0.4, 0, 0.3 * i - 0.2], shadow: false }); // slices of lime on top
  popBox(g, [0.17, TOP, 0.2], 0.16, 0.25, puffs, corn, 11);
  popBox(g, [0.33, TOP, 0.12], 0.16, -0.2, puffs, corn, 37);
  cupOf(g, [0.5, TOP, 0.22], 0.15, "rose", "sage"); cupOf(g, [0.66, TOP, 0.2], 0.15, "sage", "rose");
  /* sweets jar behind the boxes */
  const jar: P3 = [0.27, TOP, -0.17], sweets: ColorName[] = ["rose", "cream", "sage"];
  put(g, spun([[0.085, 0.002], [0.098, 0.03], [0.098, 0.13], [0.074, 0.178]], 11), pane2, { at: jar, shadow: false });
  put(g, spun([[0.084, 0.176], [0.084, 0.2], [0.016, 0.228], [0.028, 0.248], [0, 0.262]], 10), rose, { at: jar });
  for (let i = 0; i < 12; i++) { const a = i * 1.257 + Math.floor(i / 5) * 0.6, d = i > 9 ? 0.034 : 0.058; put(g, bead(0.031), mat(sweets[i % 3]!, "satin"), { at: [jar[0] + Math.cos(a) * d, 0.032 + Math.floor(i / 5) * 0.044 + TOP, jar[2] + Math.sin(a) * d], shadow: false }); }

  yield;
  /* ---- awning: posts, an arched roof of nine lengths, scallops all round ---- */
  const PY = 1.9, AW = 1.8, AD = 0.92, N = 9, sw = AW / N;
  for (const x of [-0.7, 0.74]) for (const z of [-0.33, 0.33]) { put(g, cyl(0.0165, 0.0165, PY - TOP + 0.04, 6, true), brass, { at: [x, (PY + TOP) / 2 + 0.02, z] }); put(g, spun([[0.034, 0], [0.032, 0.026], [0.015, 0.034]], 8), brass, { at: [x, TOP, z], shadow: false }); }
  const E = 0.27 * Math.cos(Math.PI / 2.35), arch = (z: number) => PY - 0.004 + 0.27 * Math.pow(Math.max(0, Math.cos(((z / (AD / 2)) * Math.PI) / 2.35)), 1.05) - E, AX = BX * 0.5;
  /* each length is one piece of cloth, slack between its seams, folded over the edge into a scallop */
  const cloth = awningPanel({ w: sw, half: AD / 2, arch, puff: -0.016, flap: 0.052, drop: 0.1, rows: 8, cols: 8 });
  for (let i = 0; i < N; i++) put(g, cloth, i % 2 ? rose : cream, { at: [-AW / 2 + (i + 0.5) * sw + AX, 0, 0] });
  put(g, awningLining({ w: AW, half: AD / 2, arch, puff: -0.016, rows: 8 }), cream, { at: [AX, 0, 0], shadow: false });
  /* closed ends: the stripes run from the arch down into their own scallops */
  const up = (z: number) => arch(z) - PY + 0.002, ends = [valance(5, AD, 0.05, 0.092, 0, up), valance(5, AD, 0.05, 0.092, 1, up)];
  for (const s of [-1, 1]) {
    ends.forEach((e, i) => put(g, e, i ? cream : rose, { at: [AX + s * (AW / 2 - 0.004), PY, 0], rot: [0, (s * Math.PI) / 2, 0] }));
    put(g, tube(Array.from({ length: 9 }, (_, i) => { const z = (i / 4 - 1) * (AD / 2); return [AX + s * (AW / 2), arch(z) + 0.002, z] as P3; }), 0.013, 10, 4), rose, { shadow: false }); // piped edge
    put(g, bead(0.038), brass, { at: [AX + s * (AW / 2 + 0.002), arch(0) + 0.014, 0] });
  }

  /* ---- menu board hanging by the right post, blank ---- */
  const menu = new THREE.Group(); menu.position.set(0.61, 1.6, 0.365); g.add(menu);
  put(menu, soft(roundRect(0.2, 0.27, 0.022), 0.026, 0.008, 2, "flat"), cream); put(menu, new THREE.PlaneGeometry(0.15, 0.22), wood, { at: [0, 0, 0.0145], shadow: false });
  for (const s of [-1, 1]) put(menu, cyl(0.004, 0.004, 0.18, 3, true), brass, { at: [s * 0.06, 0.2, 0] });
  /* two pendant lamps under the roof */
  for (const x of [-0.31, 0.27]) { put(g, spun([[0.068, 0.002], [0.076, 0.0], [0.03, 0.07], [0.012, 0.1]], 10), brass, { at: [x, 1.86, 0.1] }); put(g, bead(0.04), lamp, { at: [x, 1.865, 0.1], shadow: false }); }

  yield;
  mergeStatic(g);
  const animate = (k: number, t: number) => { pops.forEach(({ x, z, ph, h }, i) => {
    const u = (t * 1.15 + ph) % 1, up = 4 * u * (1 - u) * k, base = level(x, z) + 0.012;
    one.position.set(x + (u - 0.5) * 0.05 * k, base + up * h, z); one.rotation.set(u * 5 * k + ph * 6, ph * 9, u * 3 * k); one.scale.setScalar(0.032); one.updateMatrix(); flying.setMatrixAt(i, one.matrix);
  }); flying.instanceMatrix.needsUpdate = true; };
  animate(0, 0);
  const pc = piece("snack-cart", g, {
    label: "小食車", footprint: [1.9, 0.9], height: 2.2,
    anchors: [
      { name: "snack-a", at: [-0.34, 0, 0.86], facing: Math.PI, pose: "stand", approach: [-0.34, 1.05] },
      { name: "snack-b", at: [0.36, 0, 0.86], facing: Math.PI, pose: "stand", approach: [0.36, 1.05] },
      { name: "vendor", at: [1.0, 0, 0.03], facing: -0.5, pose: "stand", approach: [1.2, 0.35] }, // at the open end, within reach of the cups, the boxes and the guests
    ],
  }, animate);
  pc.userData.setNight = (n: boolean) => { corn.emissiveIntensity = n ? 0.55 : 0.1; pane2.emissiveIntensity = n ? 0.42 : 0; lamp.emissiveIntensity = n ? 2.4 : 0.9; };
  pc.userData.setNight(false);
  return pc;
}
