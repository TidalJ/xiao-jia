/* Tea chest with four sorts of sachets and a glass of tea in front of it. Label: 茶包盒. */
import * as THREE from "three";
import { mat, put, lathe, cyl, torus, piece, type ColorName, type Piece } from "./lod";
import { FONT, anchor, css, ease, finish, mover, own, pad, rnd, rrect, sheet, slab, tube, upright } from "./util";
import { vapor } from "./vapor";

const clamp = THREE.MathUtils.clamp;
const SORTS: { name: string; color: ColorName }[] = [{ name: "紅茶", color: "rose" }, { name: "綠茶", color: "sage" }, { name: "烏龍", color: "apricot" }, { name: "菊花", color: "butter" }];

/** Paper envelope with a crimped top edge (and bottom edge, when it is seen); stands on y = 0, front at +z. */
function envelope(w: number, h: number, both: boolean): THREE.BufferGeometry {
  const s = new THREE.Shape(), n = 6, a = 0.005; s.moveTo(-w / 2, both ? a : 0); if (!both) s.lineTo(w / 2, 0);
  if (both) for (let i = 0; i < n; i++) { s.lineTo(-w / 2 + ((i + 0.5) / n) * w, 0); s.lineTo(-w / 2 + ((i + 1) / n) * w, a); }
  s.lineTo(w / 2, h - a); for (let i = 0; i < n; i++) { s.lineTo(w / 2 - ((i + 0.5) / n) * w, h); s.lineTo(w / 2 - ((i + 1) / n) * w, h - a); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }); g.translate(0, 0, -0.002); return g;
}
/** Little print on the label: a leaf, or a flower for the chrysanthemum tea. */
function motif(flower: boolean): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (flower) { for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI * 2, r = 0.0105 + 0.0035 * Math.cos(a * 8); if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } } else { s.moveTo(-0.012, -0.011); s.quadraticCurveTo(-0.014, 0.01, 0.012, 0.013); s.quadraticCurveTo(0.013, -0.012, -0.012, -0.011); }
  return new THREE.ShapeGeometry(s, 5);
}
function sachet(parent: THREE.Object3D, color: ColorName, flower: boolean, at: [number, number, number], rot: [number, number, number], printed: boolean, both = false) {
  const b = new THREE.Group(); b.position.set(...at); b.rotation.set(...rot); parent.add(b);
  put(b, envelope(0.074, 0.106, both), mat(color, "satin")); put(b, new THREE.BoxGeometry(0.0745, 0.0045, 0.0052), mat("cream", "satin"), { at: [0, 0.0945, 0], shadow: false });
  if (printed) { put(b, slab(rrect(0.047, 0.047, 0.012), 0.002, 0, 2), mat("cream", "satin"), { at: [0, 0.062, 0.0025], shadow: false }); put(b, motif(flower), mat(flower ? "apricot" : "leafDark", "satin"), { at: [0, 0.062, 0.0043], shadow: false }); }
}

export function buildTeaBox(): Piece {
  const g = new THREE.Group(), wood = mat("walnut", "satin"), light = mat("oak", "satin"), brass = mat("brass", "metal"), cream = mat("cream", "satin");
  const W = 0.42, D = 0.21, BZ = -0.075, H = 0.09;
  const box = new THREE.Group(); box.position.z = BZ; g.add(box);

  /* chest: plinth, one carved block with four compartments, brass clasp */
  put(box, pad(W + 0.024, D + 0.024, 0.02, 0.036, 0.008, { n: 4, edgeSeg: 2 }), wood, { at: [0, 0.0102, 0] });
  const s = rrect(W, D, 0.026), cw = 0.0885, pitch = 0.0985; for (let i = 0; i < 4; i++) { const x = (i - 1.5) * pitch, a = cw / 2, b = D / 2 - 0.013; s.holes.push(new THREE.Path([[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => new THREE.Vector2(x + u!, v!)))); }
  const block = slab(s, H - 0.016, 0.003, 4, 1); block.rotateX(-Math.PI / 2); put(box, block, wood, { at: [0, 0.018 + (H - 0.016) / 2, 0] });
  put(box, pad(W - 0.02, D - 0.02, 0.004, 0.016, 0.001, { n: 2, edgeSeg: 1 }), light, { at: [0, 0.0215, 0], shadow: false });
  put(box, upright(pad(0.034, 0.026, 0.006, 0.008, 0.002, { n: 2, edgeSeg: 1 })), brass, { at: [0, 0.07, D / 2 + 0.002] });

  const lip = rrect(W - 0.019, D - 0.019, 0.017); lip.holes.push(new THREE.Path(rrect(W - 0.0255, D - 0.0255, 0.0135).getPoints(2))); const band = slab(lip, 0.016, 0, 2); band.rotateX(-Math.PI / 2);
  put(box, band, light, { at: [0, H + 0.0045, 0], shadow: false });

  /* sachets: three of each sort, leaning back like files */
  const sorts = SORTS.map(({ color }, i) => {
    const m = mover(box, `sort${i}`, [(i - 1.5) * pitch, 0.025, 0]);
    for (let j = 0; j < 3; j++) sachet(m, color, i === 3, [(rnd(i * 3 + j) - 0.5) * 0.007, 0, 0.034 - j * 0.03], [-0.2 - j * 0.07 - rnd(i + j, 3) * 0.05, 0, (rnd(i * 5 + j, 2) - 0.5) * 0.07], j === 0);
    return m;
  });

  /* lid: hollow, with a crowned top, an inlay outside and the tea list inside */
  const lid = mover(box, "lid", [0, H + 0.004, -D / 2]);
  const lr = rrect(W, D, 0.026); lr.holes.push(new THREE.Path(rrect(W - 0.0155, D - 0.0155, 0.018).getPoints(2))); const rim = slab(lr, 0.054, 0.003, 4, 1); rim.rotateX(-Math.PI / 2);
  put(lid, rim, wood, { at: [0, 0.027, D / 2] }); put(lid, pad(W + 0.016, D + 0.016, 0.02, 0.034, 0.009, { n: 4, puff: 0.004, rings: 1, edgeSeg: 2 }), wood, { at: [0, 0.0605, D / 2] });
  put(lid, upright(pad(0.034, 0.03, 0.006, 0.008, 0.002, { n: 2, edgeSeg: 1 })), brass, { at: [0, 0.018, D + 0.002] }); put(lid, cyl(0.007, 0.007, 0.008, 10), brass, { at: [0, 0.012, D + 0.008], rot: [Math.PI / 2, 0, 0] });
  put(lid, pad(0.15, 0.13, 0.008, 0.03, 0.002, { n: 4, edgeSeg: 1 }), light, { at: [0, 0.0735, D / 2] });
  sheet(lid, 0.132, 0.112, 256, (c, w, h) => {
    c.fillStyle = css("cream"); c.fillRect(0, 0, w, h); c.strokeStyle = css("honey"); c.lineWidth = 5; c.beginPath(); c.roundRect(13, 13, w - 26, h - 26, 34); c.stroke();
    c.fillStyle = css("walnut"); c.font = `700 ${h * 0.6}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("茶", w / 2, h * 0.53);
  }, false, [0, 0.0779, D / 2], [-Math.PI / 2, 0, 0], 0.024);
  sheet(lid, W - 0.028, D - 0.028, 640, (c, w, h) => {
    c.fillStyle = css("cream"); c.fillRect(0, 0, w, h); c.textAlign = "center"; c.textBaseline = "middle";
    SORTS.forEach(({ name, color }, i) => { const x = w / 2 + (i - 1.5) * w * 0.243; c.fillStyle = css(color); c.beginPath(); c.arc(x, h * 0.34, h * 0.16, 0, 7); c.fill(); c.fillStyle = css("walnut"); c.font = `700 ${h * 0.21}px ${FONT}`; c.fillText(name, x, h * 0.73); });
  }, false, [0, 0.0495, D / 2], [Math.PI / 2, 0, 0], 0.014);

  /* the glass: coaster, mug, tea; the bag hangs on a string that runs over the lip to its tag */
  const mug = new THREE.Group(); mug.position.set(0.105, 0, 0.15); mug.rotation.y = -0.35; g.add(mug);
  put(mug, lathe([[0.062, 0], [0.066, 0.004], [0.063, 0.009], [0, 0.009]], 24), light);
  const GY = 0.0095, glass = own("glass", "glass", { opacity: 0.24 }), teaMat = own("butter", "satin", { transparent: true, opacity: 0.78, depthWrite: false });
  put(mug, lathe([[0, 0], [0.037, 0], [0.0435, 0.007], [0.0465, 0.03], [0.0505, 0.105], [0.0475, 0.105], [0.0438, 0.03], [0.0375, 0.0105]], 24), glass, { at: [0, GY, 0] });
  put(mug, torus(0.049, 0.0017, 4, 24), mat("porcelain", "gloss"), { at: [0, GY + 0.105, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  put(mug, tube([[0.048, 0.085, 0], [0.072, 0.09, 0], [0.086, 0.07, 0], [0.081, 0.042, 0], [0.062, 0.028, 0], [0.0455, 0.032, 0]], 0.0062, 12, 6), glass, { at: [0, GY, 0] });
  put(mug, lathe([[0, 0.0102], [0.037, 0.0115], [0.0425, 0.03], [0.0455, 0.08], [0, 0.08]], 24), teaMat, { at: [0, GY, 0], shadow: false });
  const paper = mat("linen", "fabric"), thread = mat("porcelain", "matte"), LIP = new THREE.Vector3(0, GY + 0.1085, 0.0485), BZ0 = 0.012, TOP = GY + 0.062;
  const bag = mover(mug, "bag", [0, TOP, BZ0]);
  put(bag, upright(pad(0.044, 0.046, 0.015, 0.008, 0.006, { n: 2, edgeSeg: 2 })), paper, { at: [0, -0.026, 0] }); put(bag, upright(pad(0.03, 0.012, 0.005, 0.003, 0.002, { n: 1, edgeSeg: 1 })), paper, { at: [0, -0.003, 0] });
  const inner = mover(mug, "string-in"), outer = mover(mug, "string-out", [0, LIP.y, LIP.z + 0.004]); put(inner, cyl(0.0014, 0.0014, 1, 5), thread, { at: [0, 0.5, 0], shadow: false }); put(outer, cyl(0.0014, 0.0014, 1, 5), thread, { at: [0, -0.5, 0], shadow: false });
  put(mug, tube([[0, LIP.y, LIP.z - 0.003], [0, LIP.y + 0.0018, LIP.z], [0, LIP.y, LIP.z + 0.004]], 0.0014, 4, 5), thread, { shadow: false });
  const tag = mover(mug, "tag", [0, 0, LIP.z + 0.0055]); put(tag, upright(pad(0.028, 0.032, 0.003, 0.005, 0.001, { n: 1, edgeSeg: 1 })), mat("rose", "satin"), { at: [0, -0.016, 0] }); put(tag, motif(false), cream, { at: [0, -0.0165, 0.0022], scale: 0.72, shadow: false });

  /* the envelope of this cup, left lying on the counter */
  sachet(g, "rose", false, [-0.075, 0.0025, 0.205], [-Math.PI / 2, 0, 0.5], true, true);

  finish(g);
  g.traverse((o) => { if (o instanceof THREE.Mesh) { if (o.material === teaMat) o.renderOrder = 1; if (o.material === glass) o.renderOrder = 2; } });
  const cloud = vapor(mug, [0, GY + 0.1, -0.005], 5, 0.032, 0.27);

  const from = new THREE.Vector3(), dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), c0 = new THREE.Color(css("butter")).lerp(new THREE.Color(css("honey")), 0.25), c1 = new THREE.Color(css("honey")).lerp(new THREE.Color(css("terracotta")), 0.6), c2 = new THREE.Color(css("walnut"));
  const back = (u: number) => { const q = u - 1; return 1 + 2.2 * q * q * q + 1.2 * q * q; }; // eases out with a small overshoot
  let lastT = 0, brew = 0, fresh = true, dip = 0, phase = 0;
  const out = piece("tea-box", g, { label: "茶包盒", footprint: [0.46, 0.5], height: 0.17, mount: "surface", anchors: [anchor("use", "stand", [0, -0.78, 0.62], Math.PI, [0, 0.95])] }, (k, t) => {
    const dt = clamp(t - lastT, 0, 0.1), near = (a: number, b: number, s: number) => a + (b - a) * Math.min(1, dt * s); lastT = t;
    lid.rotation.x = -1.8 * back(clamp(k / 0.75, 0, 1));
    sorts.forEach((m, i) => { m.visible = k > 0.004; const u = back(clamp((k - 0.5 - i * 0.07) / 0.29, 0, 1)); m.position.y = 0.025 + 0.016 * u; m.rotation.x = 0.05 * u; });
    if (k > 0.5 && fresh) { brew = 0; fresh = false; } if (k < 0.05) fresh = true; // a new cup each time; the finished one stays dark
    dip = near(dip, k > 0.8 ? 1 : 0, 3); if (dip > 0.02) phase += dt * 2.9; else phase = 0;
    if (k > 0.5) brew = Math.min(1, brew + (dt * dip) / 6);
    const lift = 0.033 * dip * (0.5 - 0.5 * Math.cos(phase));
    bag.position.y = TOP + lift; bag.rotation.y = Math.sin(phase * 0.5) * 0.35 * dip;
    from.set(0, TOP + lift, BZ0); dir.set(LIP.x, LIP.y, LIP.z - 0.003).sub(from); inner.position.copy(from); inner.scale.set(1, dir.length(), 1); inner.quaternion.setFromUnitVectors(UP, dir.normalize());
    const hang = 0.026 + lift; outer.scale.set(1, hang, 1); tag.position.y = LIP.y - hang; tag.rotation.z = Math.sin(phase) * 0.12 * dip;
    const e = ease(brew); teaMat.color.copy(c0).lerp(c1, Math.min(1, e * 1.25)); if (e > 0.5) teaMat.color.lerp(c2, (e - 0.5) * 1.7); teaMat.opacity = 0.6 + e * 0.29;
    cloud.update(ease(k), t);
  });
  out.userData.animate!(0, 0); return out;
}
