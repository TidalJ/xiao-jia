/* Pantry microwave with a lunch box on its turntable. Label: 茶水間微波爐. Stands on the worktop, y = 0 is its base. */
import * as THREE from "three";
import { mat, put, cyl, lathe, sph, piece, C, type Piece } from "./lod";
import { anchor, ease, finish, FONT, mover, own, pad, sheet, steam, upright } from "./util";
import { bits, bow, box, facing, loft } from "./counter-bits";

export function buildMicrowave(): Piece {
  const g = new THREE.Group();
  const shell = mat("sky", "satin"), cream = mat("cream", "satin"), dark = mat("charcoal", "satin"), brass = mat("brass", "metal");
  const CY = 0.188, CX = -0.085, FACE = 0.168; // middle of the body, middle of the chamber, front plane of the shell

  /* shell: one soft retro body with the mouth of the chamber in it, on four feet */
  put(g, facing(loft([[0.5, 0.245, 0.06, -0.2], [0.56, 0.306, 0.085, -0.194], [0.592, 0.338, 0.1, -0.174], [0.6, 0.346, 0.106, -0.145], [0.6, 0.346, 0.106, 0.128], [0.593, 0.339, 0.102, 0.152], [0.574, 0.32, 0.092, FACE], [0.366, 0.24, 0.046, FACE, CX], [0.36, 0.234, 0.043, FACE - 0.005, CX]], 5, true)), shell, { at: [0, CY, 0] });
  for (const x of [-0.22, 0.22]) for (const z of [-0.13, 0.11]) put(g, cyl(0.022, 0.018, 0.03, 8), dark, { at: [x, 0.0155, z] });
  const lit = own("cream", "satin", { emissive: new THREE.Color(C.glowWarm), emissiveIntensity: 0 });
  put(g, facing(loft([[0.36, 0.234, 0.043, FACE - 0.005], [0.36, 0.234, 0.043, -0.13], [0.34, 0.214, 0.036, -0.145]], 4, false, true)), lit, { at: [CX, CY, 0], shadow: false });
  for (let i = 0; i < 5; i++) put(g, box(0.006, 0.008, 0.1), dark, { at: [0.2985, 0.15 + i * 0.02, -0.05], shadow: false }); // vents

  /* control panel: display, dial, two buttons */
  const px = 0.2;
  put(g, upright(pad(0.152, 0.292, 0.026, 0.05, 0.01)), cream, { at: [px, CY, FACE + 0.012] });
  const pz = FACE + 0.025;
  put(g, upright(pad(0.112, 0.052, 0.01, 0.014, 0.004, { n: 3, edgeSeg: 2 })), dark, { at: [px, 0.284, pz + 0.002] });
  const draw = (c: CanvasRenderingContext2D, W: number, H: number, mode = 0, v = 0) => { c.fillStyle = C.screenOff; c.fillRect(0, 0, W, H); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = mode === 0 ? "#8fb3ad" : mode === 1 ? C.butter : C.apricot; c.font = `700 ${H * 0.82}px ${FONT}`; c.fillText(mode === 0 ? "12:30" : mode === 1 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}` : "叮！", W / 2, H * 0.54); };
  const screen = sheet(g, 0.096, 0.038, 192, draw, true, [px, 0.284, pz + 0.0085], [0, 0, 0], 0.008);
  const dial = mover(g, "dial", [px, 0.186, pz]);
  put(dial, lathe([[0.036, 0], [0.036, 0.008], [0.031, 0.012], [0.028, 0.026], [0.024, 0.03], [0, 0.031]], 20), brass, { rot: [Math.PI / 2, 0, 0] });
  put(dial, upright(pad(0.007, 0.024, 0.006, 0.003, 0.002, { n: 1, edgeSeg: 1 })), dark, { at: [0, 0.012, 0.032] });
  put(g, upright(pad(0.044, 0.026, 0.014, 0.0125, 0.005, { n: 3, edgeSeg: 2 })), mat("apricot", "satin"), { at: [px - 0.03, 0.1, pz + 0.004] });
  put(g, upright(pad(0.044, 0.026, 0.014, 0.0125, 0.005, { n: 3, edgeSeg: 2 })), dark, { at: [px + 0.03, 0.1, pz + 0.004] });

  /* turntable with an open lunch box (mv-lunch, can be taken out): rice with a plum, greens, half an egg, carrots */
  const tt = mover(g, "turntable", [CX, CY - 0.113, 0.012]);
  put(tt, lathe([[0.03, -0.003], [0.03, 0.004], [0.125, 0.005], [0.135, 0.012], [0.13, 0.013], [0.12, 0.009], [0, 0.009]], 24), mat("glass", "glass"), { shadow: false });
  const meal = mover(tt, "lunch");
  put(meal, loft([[0.17, 0.11, 0.03, 0.0105], [0.2, 0.138, 0.04, 0.02], [0.212, 0.15, 0.044, 0.058], [0.207, 0.145, 0.042, 0.063], [0.198, 0.136, 0.038, 0.06], [0.19, 0.128, 0.034, 0.03]], 4, false, true), mat("rose", "satin"));
  const white = mat("porcelain", "satin");
  put(meal, sph(1, 14, 8), white, { at: [-0.048, 0.044, 0], scale: [0.044, 0.034, 0.06] }); put(meal, sph(0.013, 9, 7), mat("rose", "satin"), { at: [-0.048, 0.078, 0] });
  put(meal, pad(0.006, 0.126, 0.034, 0.002, 0.002, { n: 1, edgeSeg: 1 }), mat("rose", "satin"), { at: [0.004, 0.045, 0] });
  bits(meal, mat("leaf", "matte"), [[0.03, 0.058, -0.04], [0.055, 0.062, -0.046], [0.045, 0.066, -0.022], [0.076, 0.055, -0.03]], [0.019, 0.017, 0.019], 7, 5);
  put(meal, sph(1, 12, 8), white, { at: [0.05, 0.052, 0.032], scale: [0.034, 0.021, 0.026], rot: [0.3, 0, 0] }); put(meal, sph(0.0145, 9, 6), mat("butter", "satin"), { at: [0.05, 0.0685, 0.039], scale: [1, 0.6, 1], rot: [0.4, 0, 0] });

  /* door: a real frame with a window, on a hinge at the left */
  const door = mover(g, "door", [-0.284, CY, FACE + 0.003]), dw = 0.398, dh = 0.296, dx = dw / 2;
  put(door, facing(loft([[0.284, 0.182, 0.032, 0], [dw - 0.006, dh - 0.006, 0.058, 0], [dw, dh, 0.06, 0.004], [dw, dh, 0.06, 0.018], [dw - 0.008, dh - 0.008, 0.057, 0.027], [dw - 0.024, dh - 0.024, 0.05, 0.03], [0.3, 0.198, 0.038, 0.03], [0.286, 0.184, 0.033, 0.022], [0.284, 0.182, 0.032, 0]], 5)), cream, { at: [dx, 0, 0] });
  const off = new THREE.Color(C.screenOff), warm = new THREE.Color(C.glowWarm), creamC = new THREE.Color(C.cream), amber = new THREE.Color(C.apricot);
  const pane = own("screenOff", "glass", { opacity: 0.55, emissive: new THREE.Color(C.glowWarm), emissiveIntensity: 0 });
  put(door, upright(pad(0.29, 0.188, 0.006, 0.034, 0.002, { n: 4, edgeSeg: 1 })), pane, { at: [dx, 0, 0.012], shadow: false });
  put(door, bow(0.2, 0.034, 0.0095), brass, { at: [dx + 0.171, 0, 0.0295], rot: [0, 0, Math.PI / 2] });
  finish(g);

  const puffs = steam(g, [CX, 0.37, -0.02], 5, 0.03, 0.26);
  let on = false, t0 = 0, ding = -1e9, last = 0, shown = "";
  const show = (mode: number, v: number) => { const s = `${mode}|${v}`; if (s !== shown) { shown = s; screen.redraw(mode, v); } };
  const back = (u: number) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2; // quick out with a small overshoot
  return piece("office-microwave", g, { label: "茶水間微波爐", footprint: [0.6, 0.4], height: 0.361, mount: "surface", anchors: [anchor("use", "stand", [0, -0.78, 0.66], Math.PI, [0, 1.0])] },
    (k, t) => {
      const e = ease(Math.min(1, Math.max(0, k))), dt = Math.min(Math.max(t - last, 0), 0.1); last = t;
      if (!on && k > 0.5) { on = true; t0 = t; } else if (on && k < 0.5) { on = false; ding = t; } // the "ding"
      if (t < t0) t0 = t;
      const u = (t - ding) / 1.2, swing = on || u < 0 || u >= 1 ? 0 : u < 0.4 ? back(u / 0.4) : u < 0.6 ? 1 : 1 - ease((u - 0.6) / 0.4);
      door.rotation.y = -0.78 * Math.max(swing, (g.userData as { held?: number }).held ?? 0); // held: somebody has the handle in the hand
      tt.rotation.y += dt * 1.5 * e;
      const light = Math.max(e, Math.min(1, swing), (g.userData as { held?: number }).held ?? 0), flick = 0.97 + Math.sin(t * 31) * 0.03 * e;
      lit.color.lerpColors(creamC, amber, light * 0.55); lit.emissiveIntensity = light * 0.42 * flick; // warm bulb in the chamber
      pane.color.lerpColors(off, warm, light); pane.emissiveIntensity = light * 0.55 * flick; pane.opacity = 0.55 - light * 0.33;
      const left = on ? Math.max(0, 90 - (Math.floor(t - t0) % 90)) : 0;
      dial.rotation.z = on ? -(left / 90) * 2.4 : 0;
      if (on) show(1, left); else if (t >= ding && t - ding < 3) show(2, 0); else show(0, 0);
      puffs.group.position.set(CX, swing > 0 ? 0.3 : 0.365, swing > 0 ? 0.25 : -0.04); puffs.update(Math.max(e * 0.5, Math.min(1, swing) * 0.8), t);
    });
}
