/* Pantry sink, dropped into the hole of counter.ts. Label: 茶水間水槽. y = 0 is the worktop surface. */
import * as THREE from "three";
import { mat, put, cyl, lathe, sph, piece, type Piece } from "./lod";
import { anchor, ease, finish, mover, own, pad, rrect, stream, tube } from "./util";
import { loft, mug, plate } from "./counter-bits";

export function buildSink(): Piece {
  const g = new THREE.Group();
  const china = mat("porcelain", "gloss"), brass = mat("brass", "metal"), dark = mat("charcoal", "satin");
  const FLOOR = -0.176, DZ = -0.066, TZ = -0.276; // basin floor, drain and stream, tap line behind the rim

  /* basin: outer shell, soft rim that rests on the worktop, rounded inside */
  put(g, loft([[0.54, 0.3, 0.07, -0.198], [0.625, 0.385, 0.08, -0.18], [0.645, 0.405, 0.085, -0.004], [0.7, 0.46, 0.1, -0.003], [0.7, 0.46, 0.1, 0.0035], [0.691, 0.451, 0.096, 0.0085], [0.656, 0.416, 0.084, 0.0095], [0.634, 0.394, 0.076, 0.004], [0.622, 0.382, 0.072, -0.012], [0.604, 0.364, 0.068, -0.125], [0.584, 0.344, 0.064, -0.152], [0.544, 0.304, 0.056, -0.168], [0.49, 0.25, 0.05, -0.1735], [0.08, 0.08, 0.04, FLOOR, 0, DZ]], 5, true, true), china);
  put(g, lathe([[0.034, 0.0005], [0.034, 0.004], [0.028, 0.0055], [0.022, 0.0025], [0, 0.002]], 18), brass, { at: [0, FLOOR, DZ] });
  put(g, cyl(0.0145, 0.0145, 0.002, 12), dark, { at: [0, FLOOR + 0.0026, DZ], shadow: false });

  /* tap: flange, slim column, a wide swan neck, a lever at the side */
  put(g, lathe([[0.034, -0.001], [0.034, 0.006], [0.024, 0.012], [0.02, 0.03], [0.02, 0.085], [0.016, 0.094]], 16), brass, { at: [0, 0, TZ] });
  const neck: [number, number, number][] = [[0, 0.02, TZ], [0, 0.12, TZ], [0, 0.21, TZ]]; const R = (DZ - TZ) / 2;
  for (let i = 1; i <= 6; i++) { const a = Math.PI * (1 - i / 6); neck.push([0, 0.21 + Math.sin(a) * R, TZ + R + Math.cos(a) * R]); }
  neck.push([0, 0.178, DZ]); put(g, tube(neck, 0.0135, 24, 9), brass);
  put(g, lathe([[0.0125, -0.013], [0.0165, -0.013], [0.0175, -0.01], [0.0175, 0.01], [0.013, 0.014]], 14), brass, { at: [0, 0.178, DZ] });
  put(g, cyl(0.0125, 0.0125, 0.03, 12), brass, { at: [0.026, 0.056, TZ], rot: [0, 0, Math.PI / 2] });
  const lever = mover(g, "lever", [0.042, 0.056, TZ]);
  put(lever, sph(0.0165, 9, 6), brass); put(lever, tube([[0, 0.002, 0], [0.03, 0.014, 0.004], [0.085, 0.022, 0.012]], 0.0075, 6, 6), brass); put(lever, sph(0.011, 7, 5), brass, { at: [0.086, 0.022, 0.012], scale: [1.3, 0.9, 1] });

  /* behind the rim: soap bottle with a pump, sponge on a dish */
  const bx = -0.2;
  put(g, lathe([[0.03, 0.0015], [0.035, 0.008], [0.035, 0.088], [0.03, 0.106], [0.015, 0.118], [0.0135, 0.126]], 16), mat("sage", "satin"), { at: [bx, 0, TZ] });
  put(g, lathe([[0.0355, 0.03], [0.0362, 0.032], [0.0362, 0.074], [0.0355, 0.076]], 16), mat("cream", "satin"), { at: [bx, 0, TZ] });
  put(g, lathe([[0.017, 0.122], [0.0175, 0.124], [0.0175, 0.138], [0.006, 0.142], [0.0055, 0.16], [0.014, 0.162], [0.014, 0.172], [0, 0.175]], 12), dark, { at: [bx, 0, TZ] });
  put(g, tube([[bx, 0.167, TZ], [bx + 0.012, 0.168, TZ + 0.028], [bx + 0.018, 0.158, TZ + 0.042]], 0.006, 6, 6), dark);
  put(g, pad(0.13, 0.072, 0.014, 0.034, 0.006, { n: 4, edgeSeg: 1 }), mat("cream", "satin"), { at: [0.21, 0.008, TZ + 0.002] });
  put(g, pad(0.1, 0.056, 0.03, 0.016, 0.009, { n: 2, edgeSeg: 2 }), mat("butter"), { at: [0.21, 0.0305, TZ + 0.002], rot: [0, 0.06, 0] });
  put(g, pad(0.1, 0.056, 0.013, 0.016, 0.005, { n: 2, edgeSeg: 2 }), mat("sage", "satin"), { at: [0.21, 0.0505, TZ + 0.002], rot: [0, 0.06, 0] });

  /* washing up: a plate leaning on the back wall and a cup */
  const wet = own("sky", "gloss", { emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0 }), ring = mat("sky", "gloss");
  plate(g, wet, china, [-0.172, -0.078, -0.158], 0.105, [1.25, 0, 0], 22);
  mug(g, "rose", [0.17, -0.1735, -0.07], 0.047, 0.088, -0.35, [0, 0, 0], true);

  /* drying rack: tray with a lip, wire hoops, two plates and a mug upside down */
  const rx = 0.73, rz = -0.06;
  put(g, loft([[0.4, 0.28, 0.05, 0.001], [0.425, 0.305, 0.06, 0.008], [0.43, 0.31, 0.062, 0.022], [0.422, 0.302, 0.058, 0.026], [0.41, 0.29, 0.054, 0.02], [0.4, 0.28, 0.05, 0.011]], 4, false, true), mat("sage", "satin"), { at: [rx, 0, rz] });
  for (let i = 0; i < 3; i++) { // hoops: soft arches, the back one higher
    const z = rz - 0.115 + i * 0.056, m = rx - 0.065, w = 0.11, h = i === 0 ? 0.14 : 0.082;
    put(g, tube([[m - w, 0.012, z], [m - w, h * 0.5, z], [m - w * 0.84, h * 0.86, z], [m - w * 0.45, h, z], [m + w * 0.45, h, z], [m + w * 0.84, h * 0.86, z], [m + w, h * 0.5, z], [m + w, 0.012, z]], 0.0054, i ? 16 : 18, 5), brass);
  }
  for (const x of [rx - 0.175, rx + 0.045]) put(g, cyl(0.0054, 0.0054, 0.112, 5), brass, { at: [x, 0.03, rz - 0.059], rot: [Math.PI / 2, 0, 0] });
  plate(g, china, ring, [rx - 0.065, 0.118, rz - 0.095], 0.105, [1.42, 0, 0], 20);
  plate(g, mat("butter", "gloss"), china, [rx - 0.065, 0.097, rz - 0.038], 0.084, [1.42, 0, 0], 18);
  mug(g, "sky", [rx + 0.135, 0.103, rz + 0.045], 0.047, 0.088, 0.5, [Math.PI, 0, 0], true);
  finish(g);

  /* ---- water, added after the merge because every bit of it moves ---- */
  const falls = stream(g, 0, 0.168, FLOOR + 0.006, DZ, 0.0125, "water", 0.8);
  const poolM = own("water", "gloss", { transparent: true, opacity: 0, depthWrite: false }), pool = put(g, new THREE.ShapeGeometry(rrect(0.53, 0.29, 0.055), 5), poolM, { rot: [-Math.PI / 2, 0, 0], shadow: false });
  const ringG = new THREE.RingGeometry(0.86, 1, 26);
  const rings = [0, 1, 2].map(() => { const m = own("porcelain", "glow", { transparent: true, opacity: 0, depthWrite: false, emissiveIntensity: 0.35 }); return { m, o: put(g, ringG, m, { rot: [-Math.PI / 2, 0, 0], shadow: false }) }; });
  const foamM = own("porcelain", "satin", { transparent: true, opacity: 0.92, depthWrite: false }), foam = put(g, new THREE.SphereGeometry(0.03, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2), foamM, { shadow: false });
  [pool, ...rings.map((r) => r.o), foam, falls.group.children[0]!].forEach((o, i) => { o.renderOrder = 1 + i; }); // draw the clear layers from the bottom up
  const drops = Array.from({ length: 6 }, () => put(g, sph(0.0075, 7, 5), mat("water", "gloss"), { shadow: false }));
  const s4 = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 0.0055 : 0.03; if (i) s4.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s4.moveTo(r, 0); }
  const starG = new THREE.ShapeGeometry(s4), starM = own("porcelain", "glow"), stars = ([[-0.235, 0.012, -0.12], [-0.12, -0.035, -0.105], [0.71, 0.2, -0.09]] as const).map((p) => put(g, starG, starM, { at: [...p], rot: [-0.7, 0, 0], shadow: false }));

  return piece("office-sink", g, { label: "茶水間水槽", footprint: [0.7, 0.46], height: 0.33, mount: "surface", anchors: [anchor("use", "stand", [0, -0.78, 0.66], Math.PI, [0, 1.0])] },
    (k, t) => {
      const e = ease(Math.min(1, Math.max(0, k))), on = e > 0.03;
      lever.rotation.z = e * 0.62 + (on ? Math.sin(t * 17) * 0.006 : 0);
      falls.update(Math.max(0, (e - 0.12) / 0.88), t);
      const full = Math.max(0, (e - 0.64) / 0.36), y = FLOOR + 0.005 + full * 0.02;
      pool.visible = foam.visible = full > 0.01; pool.position.set(0, y, -0.01); poolM.opacity = full * 0.62;
      rings.forEach(({ m, o }, i) => { const u = (t * 0.9 + i / 3) % 1; o.visible = full > 0.01; o.position.set(0, y + 0.002, DZ); const r = 0.03 + u * 0.065; o.scale.set(r, r * 0.92, 1); m.opacity = full * (1 - u) * 0.75; });
      const b = 0.86 + Math.sin(t * 13) * 0.1; foam.position.set(0, y + 0.001, DZ); foam.scale.set(b * full + 0.001, 0.5 * (1.9 - b) * full + 0.001, b * full + 0.001);
      drops.forEach((d, i) => { const u = (t * 2.1 + i * 0.37) % 1, a = i * 2.4 + Math.floor(t * 2.1 + i * 0.37) * 1.7; d.visible = full > 0.2; d.position.set(Math.cos(a) * u * 0.062, y + 0.004 + u * (1 - u) * 0.19, DZ + Math.sin(a) * u * 0.055); d.scale.setScalar((1 - u * 0.5) * full); });
      const gl = Math.max(0, Math.sin(t * 2.6)); wet.emissiveIntensity = e * gl * 0.14;
      stars.forEach((s, i) => { const p = Math.max(0, Math.sin(t * 2.6 + i * 2.1)) ** 3; s.visible = e > 0.3 && p > 0.02; s.scale.setScalar(p * e); s.rotation.z = p * 0.8; });
    });
}
