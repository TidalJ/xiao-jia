// @ts-nocheck -- a few names are left unused; runs as is
/* Laundry corner: one matching group in porcelain, oak, sage and linen.

   buildWasher       "洗衣機"  body 0.72 x 0.66 x 0.84. animate(k, t): k 0 = shut and still, 1 = door open.
                     p.userData.parts = {
                       door(k)            0 shut .. 1 open (1.9 rad, hinge on the left, swings towards +Z)
                       drum(angle)        radians; turns the drum. Over the first 1.5 rad the clothes go from a resting heap to
                                          tumbling and the foam comes up, so ease the angle back to 0 to stop
                       shake(t, amount)   t in seconds, amount 0..1: the small tremble of the whole machine
                       load(visible)      clothes and foam in the drum
                     }
                     Children: "mv-shake" (everything), in it "mv-door", "mv-drum", "mv-load-0..2", "mv-foam".
                     The open door takes the left side, so both anchors stand from the middle to the right of it.
   buildLaundryShelf wall shelf over the washer: back at z = 0, the board is centred on y = 0 (things stand on y = 0.014).
   buildLaundryBasket "髒衣籃"  p.userData.parts.count(n), n = 0..16; cloths are "mv-cloth-0".."mv-cloth-15" (.visible).
   buildDryingRack   "晾衣架"  p.userData.parts.garments(show); animate(k, t) = wind of strength k.
                     Garments are "mv-garment-shirt|dress|trousers|towel|socks", pivot on the rail. */
import * as THREE from "three";
import { cyl, lathe, mat, mergeStatic, piece, put, sph, type Piece } from "../shared/kit";
import { clamp01, cloth, lerp, pipe, rprofile, rrect, slab, smooth, sweep, warp, type P2, type P3 } from "./soft";

const PI = Math.PI, TAU = PI * 2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Small repeatable random source, so that every build looks the same. */
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Surface from a function of (u, v), both 0..1. closed = u wraps round. Outside = the side where u runs to the right and v runs up. */
function surf(nu: number, nv: number, f: (u: number, v: number, i: number, j: number) => P3, closed = false, deg = 55): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], c = closed ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < c; i++) { pos.push(...f(i / nu, j / nv, i, j)); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * c + i, b = j * c + ((i + 1) % c), d = a + c, e = b + c; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g, deg);
}
/** Turned shape with its axis along Z: pts = [radius, z]; the outside is on the right when walking along the points. */
const turnZ = (pts: P2[], seg = 32, deg = 45) => smooth(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(PI / 2), deg);

/** Front half of a rounded block: front face at z = 0, sides run back to -depth, no back face (cheap; for things that stand or sit against something). */
function block(w: number, h: number, r: number | [number, number, number, number], depth: number, bevel: number, curve = 3, steps = 2, hole?: { y: number; r: number; seg: number }): THREE.BufferGeometry {
  const ring = (inset: number) => {
    const q = (Array.isArray(r) ? r : [r, r, r, r]).map((v) => Math.max(0.002, v - inset)) as [number, number, number, number];
    const pts = rrect(w - 2 * inset, h - 2 * inset, q).getPoints(curve), out = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]!) > 1e-6);
    if (out[0]!.distanceTo(out[out.length - 1]!) < 1e-6) out.pop();
    return out;
  };
  const rings: { p: THREE.Vector2[]; z: number }[] = [{ p: ring(0), z: -depth }];
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * PI / 2; rings.push({ p: ring(bevel * (1 - Math.cos(a))), z: -bevel * (1 - Math.sin(a)) }); }
  const n = rings[0]!.p.length, m = rings.length - 1;
  const side = surf(n, m, (_, __, i, j) => { const e = rings[j]!, q = e.p[i % n]!; return [q.x, q.y, e.z]; }, true, 180);
  const face = new THREE.Shape(rings[m]!.p);
  if (hole) face.holes.push(new THREE.Path(Array.from({ length: hole.seg }, (_, i) => new THREE.Vector2(Math.cos((-i / hole.seg) * TAU) * hole.r, hole.y + Math.sin((-i / hole.seg) * TAU) * hole.r))));
  const f = new THREE.ShapeGeometry(face, 1).toNonIndexed();
  const join = (k: "position" | "normal" | "uv", size: number) => new THREE.Float32BufferAttribute([...side.attributes[k]!.array, ...f.attributes[k]!.array], size);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", join("position", 3)); g.setAttribute("normal", join("normal", 3)); g.setAttribute("uv", join("uv", 2));
  return smooth(g, 60);
}
/** Flat rounded label shape facing +Z. */
const flat = (w: number, h: number, r: number, curve = 3) => new THREE.ShapeGeometry(rrect(w, h, r), curve);

/** A dropped piece of cloth: soft crown, folds running out to a wavy hem that is tucked under.
    Triangles: n * (2 rings + 1), plus n when closed underneath. */
function crumpled(seed: number, r: number, h: number, o: { n?: number; rings?: number; stretch?: number; fold?: number; closed?: boolean; crisp?: number } = {}): THREE.BufferGeometry {
  const { n = 14, rings = 3, stretch = 1.15, fold = 1, closed = false, crisp = 78 } = o;
  const q = rng(seed * 7919 + 13), p1 = q() * TAU, p2 = q() * TAU, p3 = q() * TAU, ox = (q() - 0.5) * 0.5, oz = (q() - 0.5) * 0.5, yaw = q() * TAU, dir = q() * TAU;
  // creases run across the piece in two directions instead of out from the middle, so it never looks like a tent
  const crease = (x: number, z: number) => (0.62 * Math.sin((x * Math.cos(dir) + z * Math.sin(dir)) * 4.6 + p1) + 0.42 * Math.sin((x * Math.cos(dir + 1.9) + z * Math.sin(dir + 1.9)) * 6 + p2)) * fold;
  const pos: number[] = [ox * r, h * (0.8 + 0.2 * crease(ox, oz)), oz * r], idx: number[] = [];
  for (let k = 0; k < rings; k++) { // the last ring is the hem, tucked under
    const hem = k === rings - 1, f = hem ? 0.88 : lerp(0.52, 1, rings > 2 ? k / (rings - 2) : 1), y = hem ? -0.16 : 0.1 + 0.74 * Math.pow(1 - Math.pow(f, 2.6), 0.62);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, keep = 1 - f, e = 0.5 * Math.sin(5 * a + p3) + 0.5 * Math.cos(3 * a + p2);
      const out = f * (1 + 0.1 * Math.cos(2 * a + p3) + 0.1 * e * f * fold), x = Math.cos(a) * out + ox * keep, z = Math.sin(a) * out + oz * keep;
      pos.push(x * r, h * (y + 0.2 * crease(x, z) + (k > 0 ? 0.2 * e * fold : 0.05 * e * fold)), z * r);
    }
  }
  const at = (k: number, i: number) => 1 + k * n + (i % n);
  for (let i = 0; i < n; i++) { idx.push(0, at(0, i + 1), at(0, i)); for (let k = 0; k < rings - 1; k++) idx.push(at(k, i), at(k, i + 1), at(k + 1, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)); }
  if (closed) { pos.push(0, -h * 0.3, 0); const c = pos.length / 3 - 1; for (let i = 0; i < n; i++) idx.push(c, at(rings - 1, i), at(rings - 1, i + 1)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx);
  g.scale(stretch, 1, 1 / stretch); g.rotateY(yaw);
  return smooth(g, crisp);
}

/* ------------------------------------------------------------------ washing machine ---- */
export function buildWasher(): Piece {
  const g = new THREE.Group(), all = new THREE.Group(); all.name = "mv-shake"; g.add(all);
  const white = mat("porcelain", "satin"), dark = mat("charcoal", "satin"), steel = mat("steel", "metal"), glass = mat("glass", "glass"), glow = mat("glowCool", "glow"), blue = mat("denim", "fabric");
  const W = 0.72, D = 0.6, zf = 0.27, zc = zf - D / 2, Y = 0.365, HOLE = 0.232;

  // plinth in shadow, then the body in two blocks with a fine joint between them
  put(all, block(0.62, 0.06, 0.02, 0.5, 0.01, 2, 1), dark, { at: [0, 0.03, zf - 0.04] });
  put(all, block(W, 0.62, [0.014, 0.014, 0.045, 0.045], D, 0.028, 4, 3, { y: Y - 0.355, r: HOLE, seg: 32 }), white, { at: [0, 0.355, zf] });
  put(all, block(W, 0.168, [0.055, 0.055, 0.014, 0.014], D, 0.028, 4, 3), white, { at: [0, 0.756, zf] });
  put(all, block(W - 0.03, 0.03, 0.004, D - 0.03, 0.004, 1, 1), dark, { at: [0, 0.668, zf - 0.016] });
  put(all, flat(W, 0.79, 0.05, 2), white, { at: [0, 0.44, zf - D], rot: [0, PI, 0] });

  // mouth: a dished collar and the rubber gasket
  put(all, turnZ([[0.236, -0.004], [0.198, -0.022]], 32), white, { at: [0, Y, zf] });
  put(all, turnZ([[0.2, -0.02], [0.18, -0.016], [0.168, -0.034], [0.172, -0.062]], 30), dark, { at: [0, Y, zf] });

  // control panel: detergent drawer, dial, display
  const py = 0.757;
  put(all, flat(0.216, 0.106, 0.021), dark, { at: [-0.215, py, zf + 0.0008], shadow: false });
  put(all, block(0.204, 0.094, 0.016, 0.012, 0.006, 3, 2), white, { at: [-0.215, py, zf + 0.012] });
  put(all, flat(0.088, 0.02, 0.01, 4), dark, { at: [-0.215, py - 0.022, zf + 0.0126], shadow: false });
  put(all, turnZ([[0.051, 0], [0.051, 0.01], [0.047, 0.014], [0.036, 0.014]], 20), steel, { at: [0.012, py, zf] });
  put(all, turnZ([[0.041, 0.01], [0.039, 0.036], [0.033, 0.041], [0, 0.042]], 20), white, { at: [0.012, py, zf] });
  put(all, flat(0.0075, 0.022, 0.0036, 2), dark, { at: [0.021, py + 0.019, zf + 0.0425], rot: [0, 0, -0.44], shadow: false });
  put(all, block(0.196, 0.078, 0.024, 0.01, 0.004, 4, 1), dark, { at: [0.215, py, zf + 0.01] });
  for (let i = 0; i < 4; i++) put(all, flat(0.02, 0.008, 0.004, 2), glow, { at: [0.196 + i * 0.027, py - 0.018, zf + 0.0108], shadow: false });
  put(all, flat(0.05, 0.015, 0.0075), glow, { at: [0.211, py + 0.013, zf + 0.0108], shadow: false });
  put(all, new THREE.RingGeometry(0.013, 0.02, 20), glow, { at: [0.152, py, zf + 0.0108], shadow: false });
  // hinge post
  put(all, cyl(0.013, 0.013, 0.13, 8), steel, { at: [-0.262, Y, zf + 0.012] });

  // drum with three paddles and pressed rings
  const drum = new THREE.Group(); drum.name = "mv-drum"; drum.position.set(0, Y, zf - 0.066); all.add(drum);
  const R = 0.226;
  put(drum, turnZ([[0.165, 0], [R, -0.004], [R, -0.1], [R - 0.013, -0.125], [R, -0.15], [R, -0.24], [R - 0.01, -0.365], [0.14, -0.385], [0, -0.37]], 24, 60), steel, { shadow: false });
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Group(); h.rotation.z = (i / 3) * TAU + 0.5; drum.add(h);
    put(h, sweep([[0.034, 0], [0.013, 0.04], [-0.013, 0.04], [-0.034, 0]], [V(0, -R, -0.005), V(0, -R, -0.03), V(0, -R, -0.36)], (u) => (u < 0.01 ? [1, 0.25] : 1), V(0, 1, 0)), steel, { shadow: false });
  }

  // clothes and foam
  const load: THREE.Group[] = [0, 1, 2].map((i) => {
    const c = new THREE.Group(); c.name = `mv-load-${i}`; all.add(c);
    put(c, crumpled([3, 8, 21][i]!, [0.135, 0.125, 0.125][i]!, 0.15, { n: 17, rings: 4, closed: true, fold: 1.1 }), i === 1 ? white : blue, { at: [0, -0.05, 0], shadow: false });
    return mergeStatic(c);
  });
  const foam = new THREE.Group(); foam.name = "mv-foam"; foam.position.set(0, Y - 0.17, zf - 0.13); all.add(foam);
  ([[-0.1, 0.038, 0.034], [-0.052, 0.01, 0.043], [0.004, 0.0, 0.038], [0.058, 0.01, 0.045], [0.106, 0.042, 0.03], [0.026, 0.042, 0.022]] as P3[]).forEach(([x, y, r], i) =>
    put(foam, sph(r, 7, 5), white, { at: [x, y, (i % 3) * 0.018], shadow: false }));

  // door: thick ring, steel trim, grip and a glass bowl; pivot on the hinge
  const door = new THREE.Group(); door.name = "mv-door"; door.position.set(-0.262, Y, zf + 0.004); all.add(door);
  const c: P3 = [0.262, 0, 0];
  put(door, turnZ([[0.166, 0.012], [0.176, 0], [0.242, 0], [0.249, 0.012], [0.246, 0.036], [0.228, 0.056], [0.19, 0.056]], 34, 50), white, { at: c });
  put(door, turnZ([[0.19, 0.056], [0.18, 0.06], [0.167, 0.05], [0.166, 0.012]], 34, 60), steel, { at: c });
  put(door, turnZ([[0.166, 0.034], [0.12, 0.057], [0.06, 0.069], [0, 0.072]], 20, 80), glass, { at: c, shadow: false });
  put(door, turnZ([[0, -0.105], [0.075, -0.1], [0.126, -0.072], [0.166, 0.006]], 22, 80), glass, { at: c, shadow: false });
  const grip = Array.from({ length: 8 }, (_, i) => { const a = -0.36 + (i / 7) * 0.72; return V(0.262 + Math.cos(a) * 0.217, Math.sin(a) * 0.217, 0.06); });
  put(door, sweep(rprofile(0.026, 0.024, 0.01, 1), grip, (u) => { const d = Math.min(u, 1 - u) / 0.15; return d >= 1 ? 1 : 0.5 + 0.5 * Math.sqrt(1 - (1 - d) ** 2); }, V(0, 0, 1)), dark);

  for (const m of [door, drum, foam, all]) mergeStatic(m);
  const rest: P3[] = [[-0.085, -0.115, 0.55], [0.085, -0.12, -0.45], [0.005, -0.045, 0.1]];
  const setDrum = (angle: number) => {
    drum.rotation.z = angle;
    const k = clamp01(Math.abs(angle) / 1.5), e = k * k * (3 - 2 * k), dir = Math.sign(angle) || 1;
    load.forEach((m, i) => { // ride up the wall with the drum, drop across, land at the bottom again
      const u = (((Math.abs(angle) / TAU) * 0.85 + i / 3) % 1 + 1) % 1, r = 0.125, a0 = -PI * 0.62, a1 = PI * 0.24;
      let x: number, y: number;
      if (u < 0.62) { const a = lerp(a0, a1, u / 0.62); x = Math.cos(a) * r; y = Math.sin(a) * r; }
      else { const s = (u - 0.62) / 0.38; x = lerp(Math.cos(a1), Math.cos(a0), s) * r; y = lerp(Math.sin(a1), Math.sin(a0), s * s) * r + Math.sin(s * PI) * 0.02; }
      const q = rest[i]!;
      m.position.set(lerp(q[0], x * dir, e), Y + lerp(q[1], y, e), zf - 0.2 - i * 0.045);
      m.rotation.set(0.35 * (i - 1), 0, lerp(q[2], angle * 1.2 + i * 2, e));
    });
    foam.scale.setScalar(Math.max(0.001, e)); foam.rotation.z = Math.sin(angle * 1.7) * 0.18 * e;
  };
  setDrum(0);
  const setDoor = (k: number) => { door.rotation.y = -1.9 * k; };
  g.userData.parts = {
    door: setDoor, drum: setDrum,
    shake: (t: number, amount: number) => { all.position.x = Math.sin(t * 30) * 0.004 * amount; all.rotation.z = Math.sin(t * 23) * 0.0025 * amount; },
    load: (v: boolean) => { for (const m of load) m.visible = v; foam.visible = v; },
  };
  mergeStatic(g);
  return piece("washer", g, {
    label: "洗衣機", footprint: [0.72, 0.66], height: 0.84,
    anchors: [
      { name: "stand-left", at: [0.0, 0, 0.62], facing: PI, pose: "stand", approach: [0.0, 0.72] },
      { name: "stand-right", at: [0.54, 0, 0.62], facing: PI, pose: "stand", approach: [0.54, 0.72] },
    ],
  }, (k) => setDoor(k));
}

/* ------------------------------------------------------------------ shelf over the washer ---- */
export function buildLaundryShelf(): Piece {
  const g = new THREE.Group();
  const oak = mat("oak", "satin"), white = mat("porcelain", "satin"), sage = mat("sage", "satin"), linen = mat("linen", "fabric"), glass = mat("glass", "glass"), leaf = mat("leaf", "matte");
  const W = 0.86, D = 0.22, T = 0.014;
  put(g, slab(rrect(W, D, [0.012, 0.012, 0.045, 0.045]), 0.028, 0.01, 4), oak, { at: [0, 0, D / 2], rot: [-PI / 2, 0, 0] });
  // two bent brackets and a hanging rail
  for (const s of [-1, 1]) put(g, pipe([[s * 0.33, -0.16, 0.012], [s * 0.33, -0.022, 0.012], [s * 0.33, -0.022, 0.17]], 0.009, 0.03, 6, 3), white);
  put(g, pipe([[-0.33, -0.022, 0.15], [-0.33, -0.075, 0.15], [0.33, -0.075, 0.15], [0.33, -0.022, 0.15]], 0.007, 0.02, 6, 3), white);
  // a hand cloth over the rail
  put(g, cloth(0.17, 0.4, (x, z) => { const s = z / 0.2, a = Math.max(-1, Math.min(1, s * 6)); const drop = Math.max(0, Math.abs(z) - 0.033) * (z > 0 ? 1.15 : 0.85); return [x, -0.066 - drop - (1 - Math.cos(a * PI / 2)) * 0.009, 0.15 + Math.sin(a * PI / 2) * 0.011 + (z > 0 ? 1 : -1) * drop * 0.05 + Math.sin(x * 34 + 1) * drop * 0.05]; }, 5, 8, 0.008), linen, { at: [-0.17, 0, 0] });

  // folded towels: each one shows its rounded fold to the front
  const fold = (w: number, h: number, d: number) => sweep(rprofile(d, h, h * 0.49, 2), [V(-w / 2, 0, 0), V(-w / 2 + 0.008, 0, 0), V(w / 2 - 0.008, 0, 0), V(w / 2, 0, 0)], (u) => (u < 0.01 || u > 0.99 ? [0.985, 0.7] : 1), V(0, 1, 0));
  ([[0.036, 0.23, 0], [0.034, 0.222, 0.004], [0.032, 0.226, -0.003]] as P3[]).reduce((y, [h, w, dx], i) => {
    put(g, fold(w, h * 0.52, 0.165), i === 1 ? sage : linen, { at: [-0.285 + dx, y + h * 0.26, 0.112], rot: [0, 0, 0] });
    put(g, fold(w - 0.004, h * 0.52, 0.16), i === 1 ? sage : linen, { at: [-0.285 + dx, y + h * 0.74, 0.11] });
    return y + h;
  }, T);
  // jar of pegs
  put(g, lathe([[0, 0], [0.045, 0], [0.052, 0.008], [0.053, 0.08], [0.044, 0.096], [0.046, 0.104]], 14), glass, { at: [-0.075, T, 0.11], shadow: false });
  put(g, lathe([[0.044, 0], [0.049, 0.005], [0.049, 0.015], [0.042, 0.021], [0, 0.022]], 14), oak, { at: [-0.075, T + 0.1, 0.11] });
  const q = rng(77);
  for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.012 + 0.016 * (i % 3) / 2; put(g, new THREE.BoxGeometry(0.012, 0.062, 0.008), oak, { at: [-0.075 + Math.cos(a) * r, T + 0.036 + (i % 2) * 0.022, 0.11 + Math.sin(a) * r], rot: [q() * 0.9 - 0.45, a, q() * 0.9 - 0.45], shadow: false }); }
  // detergent jug with a cut-out handle, and a pump bottle
  const jug = new THREE.Shape();
  jug.moveTo(-0.058, 0.01); jug.quadraticCurveTo(-0.058, 0, -0.048, 0); jug.lineTo(0.048, 0); jug.quadraticCurveTo(0.058, 0, 0.058, 0.01); jug.lineTo(0.058, 0.105);
  jug.quadraticCurveTo(0.058, 0.15, 0.03, 0.152); jug.lineTo(-0.012, 0.152); jug.quadraticCurveTo(-0.058, 0.142, -0.058, 0.09); jug.lineTo(-0.058, 0.01);
  const grip = new THREE.Path(Array.from({ length: 14 }, (_, i) => { const a = (-i / 14) * TAU; return new THREE.Vector2(0.014 + Math.cos(a) * 0.013, 0.1 + Math.sin(a) * 0.026); })); jug.holes.push(grip);
  put(g, slab(jug, 0.068, 0.012, 4, 1), sage, { at: [0.075, T, 0.112], rot: [0, -0.18, 0] });
  put(g, lathe([[0.024, 0], [0.024, 0.024], [0.019, 0.031], [0, 0.032]], 12), white, { at: [0.064, T + 0.148, 0.11] });
  put(g, block(0.066, 0.05, 0.012, 0.002, 0.001, 3, 1), white, { at: [0.062, T + 0.046, 0.1475], rot: [0, -0.18, 0], shadow: false });
  put(g, lathe([[0, 0], [0.033, 0], [0.037, 0.005], [0.037, 0.1], [0.03, 0.12], [0.013, 0.126], [0.013, 0.142], [0, 0.142]], 13), white, { at: [0.183, T, 0.112] });
  put(g, pipe([[0.183, T + 0.135, 0.112], [0.183, T + 0.17, 0.112], [0.183, T + 0.168, 0.15]], 0.0055, 0.012, 6, 2), oak);
  // small trailing plant
  put(g, lathe([[0, 0], [0.036, 0], [0.041, 0.006], [0.05, 0.075], [0.053, 0.08], [0.049, 0.084], [0.044, 0.074], [0, 0.07]], 14), white, { at: [0.315, T, 0.115] });
  plant(g, leaf, V(0.315, T + 0.072, 0.115));
  mergeStatic(g);
  return piece("laundryShelf", g, { footprint: [0, 0], height: 0.3, anchors: [], mount: "wall" });
}
/** One closed leaf along +Z (length l, width w): rounded outline, sunken midrib, drooping by `bend`. 10 triangles.
    `soft` 0..1 blends the shading towards straight up, so that a cluster reads as one soft plant. */
export function leafGeo(l: number, w: number, bend = 0.4, soft = 0.45): THREE.BufferGeometry {
  const y = (t: number) => -bend * t * t * l, up = w * 0.13;
  const p: P3[] = [[0, 0, 0], [-w / 2, y(0.36) + up, l * 0.36], [-w * 0.34, y(0.74) + up * 0.6, l * 0.74], [0, y(1), l], [w * 0.34, y(0.74) + up * 0.6, l * 0.74], [w / 2, y(0.36) + up, l * 0.36], [0, y(0.5), l * 0.5]];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(14), 2));
  g.setIndex([6, 0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 0, 5, 1, 1, 5, 4, 1, 4, 2, 2, 4, 3]);
  const s = smooth(g, 20), n = s.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i); v.y += soft * 1.4 * (v.y > 0 ? 1 : 0.4); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return s;
}
/** Turn a leaf: `yaw` round the stem (0 = +Z), `lift` radians above the horizon. */
export const leafRot = (yaw: number, lift: number, roll = 0) => new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-lift, yaw, roll, "YXZ"))).toArray().slice(0, 3) as P3;
function plant(g: THREE.Group, m: THREE.Material, c: THREE.Vector3) {
  const q = rng(5);
  for (let i = 0; i < 16; i++) { // upright leaves in the middle, arching ones outside
    const a = i * 2.4, k = i / 15, l = 0.066 + q() * 0.024;
    put(g, leafGeo(l, l * 0.62, 0.45), m, { at: [c.x + Math.sin(a) * 0.026 * (0.4 + k), c.y + 0.03 * (1 - k) + 0.006, c.z + Math.cos(a) * 0.026 * (0.4 + k)], rot: leafRot(a, 1.15 - k * 0.95) });
  }
  for (const [dx, len, ph] of [[0.024, 0.2, 0], [-0.03, 0.12, 1.7]] as P3[]) { // two trailing vines
    const path = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return V(c.x + dx + Math.sin(t * 5 + ph) * 0.012, c.y + 0.012 + Math.sin(Math.min(1, t * 2.4) * PI) * 0.012 - Math.max(0, t - 0.25) * len, c.z + 0.03 + Math.min(1, t * 3) * 0.036 + Math.max(0, t - 0.3) * 0.05); });
    put(g, sweep([[0.003, 0], [-0.0015, 0.0026], [-0.0015, -0.0026]], path), m, { shadow: false });
    for (let i = 2; i < 7; i++) { const s = i % 2 ? 1 : -1; put(g, leafGeo(0.046, 0.036, 0.3), m, { at: [path[i]!.x, path[i]!.y, path[i]!.z], rot: leafRot(s * 0.9, -0.55) }); }
  }
}

/* ------------------------------------------------------------------ laundry basket ---- */
export function buildLaundryBasket(): Piece {
  const g = new THREE.Group(), oak = mat("oak", "matte"), linen = mat("cream", "fabric");
  const Y0 = 0.02, Y1 = 0.462, ROWS = 6, N = 10;
  const rad = (v: number) => 0.216 + 0.072 * Math.sin(Math.min(1, v * 1.08) * PI * 0.56) - 0.012 * Math.max(0, v - 0.75) * 4;
  // woven bands: every row bulges out over one stake and dives behind the next, the row above does the opposite
  put(g, surf(N * 4, ROWS * 3, (u, _, __, j) => {
    const a = u * TAU, row = Math.min(ROWS - 1, Math.floor(j / 3)), st = j - row * 3, v = (row + [0, 0.27, 0.73, 1][st]!) / ROWS;
    const r = rad(v) + (st % 3 ? 0.004 + 0.013 * Math.cos(N * a + row * PI) : -0.008);
    return [Math.sin(a) * r, lerp(Y0, Y1, v), Math.cos(a) * r];
  }, true, 180), oak);
  for (let k = 0; k < N * 2; k++) { // stakes
    const a = (k / (N * 2)) * TAU, s = 0.04;
    put(g, surf(2, 4, (u, v) => { const r = rad(v) + (u === 0.5 ? 0.0075 : -0.006), b = a + (u - 0.5) * s * 2; return [Math.sin(b) * r, lerp(Y0, Y1, v), Math.cos(b) * r]; }, false, 180), oak, { shadow: false });
  }
  put(g, lathe([[0.2, 0], [0.228, 0.004], [0.232, 0.018], [0.222, 0.03]], 24), oak);
  // linen lining, folded out over the rim with a soft wavy hem
  const C1 = 28, pr: P3[] = [[0, 0.262, 0], [0.16, 0.258, 0], [0.226, 0.28, 0.2], [0.25, 0.37, 0.3], [0.255, 0.465, 0.2], [0.266, 0.492, 0], [0.284, 0.496, 0], [0.298, 0.478, 0.1], [0.309, 0.43, 0.5], [0.318, 0.386, 1], [0.304, 0.384, 1]];
  put(g, surf(C1, pr.length - 1, (u, _, __, j) => {
    const a = u * TAU, [r, y, w] = pr[j]!, f = Math.cos(7 * a + 0.4) * 0.006 * w, h = j >= 9 ? Math.cos(7 * a) * 0.008 : 0;
    return [Math.sin(-a) * (r + f), y + h, Math.cos(-a) * (r + f)];
  }, true, 70), linen);
  // handles: two bent loops laced through the hem
  for (const s of [-1, 1]) {
    const path = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * PI; return V(s * (0.306 + Math.sin(a) * 0.016), 0.405 + Math.sin(a) * 0.125, -Math.cos(a) * 0.095); });
    put(g, sweep([0, 1, 2, 3, 4, 5].map((k) => [Math.cos((k / 6) * TAU) * 0.0135, Math.sin((k / 6) * TAU) * 0.0135] as P2), path), oak);
    for (const z of [-1, 1]) put(g, cyl(0.02, 0.02, 0.014, 7), oak, { at: [s * 0.312, 0.398, z * 0.095], rot: [0, 0, PI / 2] });
  }
  const parts = heap(g);
  mergeStatic(g);
  g.userData.parts = parts; parts.count(0);
  return piece("laundryBasket", g, { label: "髒衣籃", footprint: [0.64, 0.62], height: 0.53, anchors: [{ name: "use", at: [0, 0, 0.56], facing: PI, pose: "stand", approach: [0, 0.68] }] });
}
/** A limp flattened tube (sock, sleeve): size(u) = [half thickness, half width]; `wide` = the direction of its width. */
const limp = (path: THREE.Vector3[], n: number, size: (u: number) => P2, wide: THREE.Vector3) =>
  smooth(sweep(Array.from({ length: n }, (_, k) => [Math.cos((k / n) * TAU), Math.sin((k / n) * TAU)] as P2), path, size, wide), 110);
/** The 16 cloths. 0 to 7 fill the basket, 8 to 15 heap it up. */
function heap(g: THREE.Group) {
  const cols = [mat("denim", "fabric"), mat("blush", "fabric"), mat("sage", "fabric"), mat("butter", "fabric")];
  // [colour, x, y, z, radius, height, tilt x, tilt z]
  const spec: [number, number, number, number, number, number, number, number][] = [
    [0, -0.075, 0.275, -0.07, 0.15, 0.11, 0, 0], [1, 0.09, 0.275, -0.05, 0.145, 0.11, 0, 0], [3, 0.0, 0.29, 0.08, 0.15, 0.11, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0],
    [2, -0.09, 0.365, 0.0, 0.145, 0.11, 0, 0.1], [0, 0.1, 0.37, 0.05, 0.145, 0.11, 0, -0.1], [3, 0.02, 0.38, -0.09, 0.15, 0.11, -0.1, 0], [1, 0, 0, 0, 0, 0, 0, 0],
    [1, -0.09, 0.455, 0.06, 0.155, 0.1, 0.12, 0.12], [2, 0.1, 0.455, 0.05, 0.155, 0.1, 0.12, -0.15], [0, 0.0, 0.465, -0.09, 0.16, 0.1, -0.15, 0], [3, 0.09, 0.51, -0.05, 0.15, 0.1, -0.1, -0.22],
    [1, -0.09, 0.52, -0.03, 0.15, 0.1, -0.05, 0.24], [0, 0.0, 0.54, 0.075, 0.155, 0.1, 0.26, 0], [3, -0.02, 0.59, -0.02, 0.15, 0.1, -0.06, 0.1], [2, 0.03, 0.635, 0.02, 0.13, 0.1, 0.12, -0.12],
  ];
  const all = spec.map(([c, x, y, z, r, h, tx, tz], i) => {
    const m = new THREE.Group(); m.name = `mv-cloth-${i}`; g.add(m);
    if (i === 3) { // sock hanging over the front rim
      const a = 0.5, hx = Math.sin(a), hz = Math.cos(a), P = (o: number, yy: number, side = 0) => V(hx * o + hz * side, yy, hz * o - hx * side);
      const path = [P(0.2, 0.44), P(0.25, 0.505), P(0.297, 0.524), P(0.33, 0.49), P(0.336, 0.41), P(0.34, 0.345, 0.006), P(0.341, 0.305, 0.034), P(0.34, 0.288, 0.085), P(0.338, 0.287, 0.122)];
      put(m, limp(path, 6, (u) => (u > 0.95 ? [0.014, 0.027] : u > 0.8 ? [0.023, 0.042] : u > 0.55 ? [0.024, 0.045] : [0.02, 0.037]), V(hz, 0, -hx)), cols[c]!);
    } else if (i === 7) { // sleeve hanging out on the other side
      const a = -0.95, hx = Math.sin(a), hz = Math.cos(a), P = (o: number, yy: number, side = 0) => V(hx * o + hz * side, yy, hz * o - hx * side);
      const path = [P(0.07, 0.4), P(0.17, 0.47), P(0.265, 0.522), P(0.325, 0.5), P(0.341, 0.41, 0.01), P(0.343, 0.31, -0.008), P(0.343, 0.232, 0.006), P(0.343, 0.226, 0.006)];
      put(m, limp(path, 6, (u) => (u > 0.97 ? [0.012, 0.04] : [0.021 + 0.004 * Math.sin(u * 15), lerp(0.072, 0.05, u)]), V(hz, 0, -hx)), cols[c]!);
    } else {
      const lie = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tx, 0, tz)), V(1, 1, 1));
      put(m, warp(crumpled(100 + i * 3, r, h, { n: 16, rings: 3, stretch: 1.12, fold: 1.35 }).applyMatrix4(lie), (v) => { // stay inside the lining
        const d = Math.hypot(v.x, v.z), max = v.y < 0.47 ? 0.238 : 0.262; if (d > max) { v.x *= max / d; v.z *= max / d; v.y += (d - max) * 0.5; }
      }, 78), cols[c]!);
    }
    return mergeStatic(m);
  });
  return { count: (n: number) => { all.forEach((m, i) => { m.visible = i < n; }); } };
}

/* ------------------------------------------------------------------ drying rack ---- */
const oval = (n: number): P2[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.7), Math.sin(a)]; });
/** Hanging fabric volume: rows = [y, centre x, half width, half depth] from top to bottom. */
const hang = (rows: [number, number, number, number][], n = 14) =>
  sweep(oval(n), rows.map(([y, x]) => V(x, y, 0)), (u) => { const r = rows[Math.round(u * (rows.length - 1))]!; return [r[2], r[3]]; }, V(0, 0, 1));
/** Gentle wave and folds that grow towards the hem; `len` = garment length. */
const drape = (g: THREE.BufferGeometry, len: number, wave: number, freq: number, ph: number, deg = 60) => warp(g, (v) => {
  const k = Math.pow(clamp01(-v.y / len), 1.3); v.z += Math.sin(v.x * freq + ph) * wave * k + Math.sin(-v.y * 7 + ph) * 0.006 * k; v.y += Math.sin(v.x * freq * 0.7 + ph * 2) * wave * 0.35 * k;
}, deg);
/** Clothes peg pinched on the rail. */
function peg(p: THREE.Group, x: number, m: THREE.Material, z = 0) {
  for (const s of [-1, 1]) put(p, slab(rrect(0.018, 0.062, 0.006), 0.009, 0, 1), m, { at: [x, 0.0, z + s * 0.0125], rot: [s * -0.13, 0, 0] });
}
function hanger(p: THREE.Group, w: number, m: THREE.Material, hook: THREE.Material) {
  const n = 5, ring = Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * 0.005, Math.sin((i / n) * TAU) * 0.005] as P2);
  put(p, smooth(sweep(ring, [V(0, -0.075, 0), V(0, -0.03, 0), V(0, -0.012, -0.016), V(0, 0.01, -0.017), V(0, 0.019, 0), V(0, 0.01, 0.017), V(0, -0.006, 0.018)]), 80), hook);
  put(p, sweep([[0.011, 0], [0, 0.011], [-0.011, 0], [0, -0.011]], [V(-w, -0.118, 0), V(-w * 0.75, -0.1, 0), V(0, -0.07, 0), V(w * 0.75, -0.1, 0), V(w, -0.118, 0)], undefined, V(0, 0, 1)), m);
}

export function buildDryingRack(): Piece {
  const g = new THREE.Group(), white = mat("porcelain", "satin"), oak = mat("oak", "satin");
  const sage = mat("sage", "fabric"), blush = mat("blush", "fabric"), denim = mat("denim", "fabric"), butter = mat("butter", "fabric");
  const TOP = 1.2, ZT = 0.25, ZF = 0.275, r = 0.0125;
  // two crossing frames: each leg pair runs from one side of the floor to the other side of the top
  for (const s of [-1, 1]) {
    const x = s > 0 ? 0.7 : 0.665;
    put(g, pipe([[-x, 0.03, s * ZF], [-x, TOP, -s * ZT], [x, TOP, -s * ZT], [x, 0.03, s * ZF]], r, 0.05, 7, 4), white);
    const at = (y: number) => lerp(s * ZF, -s * ZT, (y - 0.03) / (TOP - 0.03));
    put(g, cyl(0.009, 0.009, x * 2, 7), white, { at: [0, 0.2, at(0.2)], rot: [0, 0, PI / 2] });
    for (const e of [-1, 1]) put(g, lathe([[0.02, 0], [0.022, 0.01], [0.019, 0.05], [0.0125, 0.056]], 9), oak, { at: [e * x, 0, s * (ZF + 0.004)] });
  }
  // wooden arms that hold the frames open, with two more rails between them
  for (const e of [-1, 1]) {
    const arm = Array.from({ length: 8 }, (_, i) => { const t = i / 3.5 - 1; return V(e * 0.585, TOP + 0.026 + 0.012 * (1 - t * t), t * 0.3); });
    put(g, sweep(rprofile(0.036, 0.028, 0.011, 1), arm, (u) => (u < 0.01 || u > 0.99 ? 0.55 : 1), V(0, 1, 0)), oak);
    put(g, cyl(0.023, 0.023, 0.05, 10), oak, { at: [e * 0.69, 0.03 + (TOP - 0.03) * (ZF / (ZF + ZT)), 0.004], rot: [0, 0, PI / 2] });
  }
  for (const z of [-0.085, 0.085]) put(g, cyl(0.009, 0.009, 1.24, 7), white, { at: [0, TOP + 0.02, z], rot: [0, 0, PI / 2] });

  const all: THREE.Group[] = [];
  const garment = (name: string, x: number, z: number, make: (p: THREE.Group) => void, y = TOP) => { const p = new THREE.Group(); p.name = `mv-garment-${name}`; p.position.set(x, y, z); make(p); g.add(mergeStatic(p)); all.push(p); };

  garment("shirt", -0.37, ZT, (p) => {
    hanger(p, 0.15, oak, white);
    const body = hang([[-0.078, 0, 0.058, 0.022], [-0.09, 0, 0.082, 0.027], [-0.112, 0, 0.142, 0.031], [-0.135, 0, 0.18, 0.033], [-0.2, 0, 0.183, 0.036], [-0.32, 0, 0.184, 0.036], [-0.44, 0, 0.192, 0.036], [-0.505, 0, 0.196, 0.034], [-0.51, 0, 0.19, 0.026]], 16);
    put(p, drape(body, 0.51, 0.016, 21, 0.4), sage);
    for (const s of [-1, 1]) put(p, drape(sweep(oval(10), [V(s * 0.13, -0.15, 0), V(s * 0.19, -0.172, 0), V(s * 0.262, -0.222, 0), V(s * 0.292, -0.248, 0), V(s * 0.296, -0.251, 0)], (u) => (u > 0.95 ? [0.066, 0.022] : [lerp(0.056, 0.072, u), 0.03]), V(0, 0, 1)), 0.5, 0.01, 18, s), sage);
    put(p, new THREE.TorusGeometry(0.062, 0.0085, 5, 14).rotateX(PI / 2).scale(1, 1, 0.45), sage, { at: [0, -0.08, 0.001] });
  });
  garment("dress", 0.4, ZT, (p) => {
    hanger(p, 0.1, oak, white);
    const rows: [number, number, number, number][] = [[-0.12, 0, 0.088, 0.024], [-0.135, 0, 0.112, 0.03], [-0.2, 0, 0.118, 0.036], [-0.27, 0, 0.1, 0.035], [-0.3, 0, 0.112, 0.042], [-0.37, 0, 0.15, 0.055], [-0.46, 0, 0.186, 0.066], [-0.55, 0, 0.212, 0.074], [-0.556, 0, 0.205, 0.064]];
    const n = 27, body = sweep(oval(n), rows.map(([y]) => V(0, y, 0)), (u) => { const q = rows[Math.round(u * 8)]!; return [q[2], q[3]]; }, V(0, 0, 1));
    put(p, warp(body, (v) => { const k = clamp01((-v.y - 0.28) / 0.28), a = Math.atan2(v.z * 2.8, v.x), f = 1 + 0.2 * k * Math.cos(9 * a); v.z *= f; v.x *= 1 + 0.03 * k * Math.cos(9 * a); v.z += Math.sin(v.x * 9) * 0.014 * k; }, 65), blush);
    put(p, hang([[-0.262, 0, 0.103, 0.04], [-0.268, 0, 0.108, 0.044], [-0.29, 0, 0.11, 0.046], [-0.296, 0, 0.106, 0.042]], 16), white);
    for (const s of [-1, 1]) put(p, sweep(rprofile(0.03, 0.05, 0.012, 1), [V(s * 0.075, -0.14, 0), V(s * 0.066, -0.1, 0), V(s * 0.062, -0.082, 0)], undefined, V(0, 0, 1)), blush);
  });
  garment("trousers", 0.36, -ZT, (p) => {
    put(p, hang([[0.012, 0, 0.138, 0.018], [0.006, 0, 0.144, 0.022], [-0.035, 0, 0.146, 0.026], [-0.12, 0, 0.158, 0.038], [-0.19, 0, 0.162, 0.038], [-0.215, 0, 0.158, 0.03]], 16), denim);
    for (const s of [-1, 1]) put(p, drape(hang([[-0.15, s * 0.08, 0.076, 0.034], [-0.22, s * 0.084, 0.076, 0.036], [-0.36, s * 0.09, 0.07, 0.034], [-0.54, s * 0.094, 0.066, 0.033], [-0.556, s * 0.094, 0.069, 0.035], [-0.6, s * 0.094, 0.069, 0.035], [-0.605, s * 0.094, 0.062, 0.026]], 10), 0.6, 0.012, 14, s * 1.3 + 0.5), denim);
    for (const s of [-1, 1]) peg(p, s * 0.105, oak);
  });
  garment("towel", -0.28, -ZT, (p) => {
    const f = 0.42, b = 0.3, L = f + b;
    put(p, cloth(0.42, L, (x, z) => { // over the rail: long side to the front
      const s = z + L / 2 - b, a = Math.max(-1, Math.min(1, s / 0.028)), d = Math.max(0, Math.abs(s) - 0.028), k = d / f;
      return [x * (1 - 0.02 * k), 0.016 - (1 - Math.cos(a * PI / 2)) * 0.016 - d, Math.sin(a * PI / 2) * 0.017 + Math.sign(s) * d * 0.03 + Math.sin(x * 17 + (s > 0 ? 0 : 1.5)) * 0.02 * k];
    }, 8, 9, 0.014), butter);
    for (const [y, h] of [[-0.335, 0.022], [-0.37, 0.01]] as P2[]) put(p, cloth(0.424, h, (x, z) => [x * 0.985, y + z, 0.0205 + 0.0098 + Math.sin(x * 17) * 0.0165], 8, 1, 0.004), white, { shadow: false });
    for (const s of [-1, 1]) peg(p, s * 0.15, oak);
  });
  garment("socks", 0.045, ZT, (p) => {
    for (const s of [-1, 1]) {
      const x = s * 0.055 - 0.02, up = V(0, 0, 1);
      put(p, smooth(sweep(oval(8), [V(x, 0.012, 0), V(x, 0.004, 0), V(x, -0.07, 0), V(x + 0.002, -0.14, 0), V(x + 0.014, -0.178, 0), V(x + 0.05, -0.2, 0.002), V(x + 0.082, -0.204, 0.004), V(x + 0.094, -0.204, 0.004)], (u) => (u < 0.05 ? [0.03, 0.012] : u > 0.95 ? [0.018, 0.01] : u > 0.5 && u < 0.65 ? [0.042, 0.022] : [0.034, 0.02]), up), 80), butter);
      put(p, sweep(oval(8), [V(x, -0.012, 0), V(x, -0.03, 0)], () => [0.0355, 0.0215], up), white, { shadow: false });
      peg(p, x, oak);
    }
  });

  mergeStatic(g);
  g.userData.parts = { garments: (show: boolean) => { for (const m of all) m.visible = show; } };
  return piece("dryingRack", g, {
    label: "晾衣架", footprint: [1.52, 0.62], height: 1.25,
    anchors: [
      { name: "stand-left", at: [-0.36, 0, 0.55], facing: PI, pose: "stand", approach: [-0.36, 0.72] }, // hands of the characters meet the front rail
      { name: "stand-right", at: [0.36, 0, 0.55], facing: PI, pose: "stand", approach: [0.36, 0.72] },
    ],
  }, (k, t) => all.forEach((m, i) => { // swing on the rail, each one a little late
    m.rotation.x = (Math.sin(t * 1.5 + i * 1.1) * 0.085 + Math.sin(t * 2.7 + i * 2.3) * 0.03 + 0.05) * k * (i === 1 ? 0.8 : 1);
    m.rotation.z = Math.sin(t * 1.9 + i * 1.7) * 0.035 * k;
  }));
}
